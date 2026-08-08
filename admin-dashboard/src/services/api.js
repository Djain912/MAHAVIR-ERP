/**
 * API Service Configuration
 * Centralized axios instance for API calls
 * 
 * Features:
 * - Environment-based API URL
 * - Automatic request caching for GET requests
 * - Cache invalidation on mutations (POST/PUT/DELETE)
 * - Browser cache support
 */

import axios from 'axios';
import { getFromCache, setInCache, invalidateCache, TTL } from '../utils/apiCache.js';

// Auto-switches between local and production based on build mode
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// Cache only small reference lists. Transactional data deliberately remains
// live; related mutations invalidate these reference entries below.
const CACHE_ROUTES = {
  '/retailers': TTL.SHORT,
  '/wholesalers': TTL.SHORT,
  '/drivers': TTL.SHORT,
  '/products': TTL.SHORT,
  '/counter-sales/products': TTL.SHORT,
  '/driver-performance/drivers': TTL.SHORT,
  '/driver-performance/managers': TTL.SHORT,
};

// Routes that should NOT use client-side cache (need real-time data)
const NO_CACHE_ROUTES = [
  '/executive-analytics', // Executive analytics must always reflect current source records
  '/driver-loads',     // Real-time load status
  '/picklists',        // Real-time status
  '/credit-ledger/customer/',    // Customer-specific ledger - must be fresh
  '/credit-ledger/invoice/',     // Invoice-specific details - must be fresh
  '/credit-ledger/outstanding',  // Customer-specific outstanding
  '/credit-ledger/paid',         // Customer-specific paid
];

// Routes to invalidate when mutation happens
const INVALIDATION_MAP = {
  '/credit-management': ['credit-management', 'credit-ledger'],
  '/credit-ledger': ['credit-management', 'credit-ledger'],
  '/cash-collections': ['cash-collections', 'credit-management', 'credit-ledger', 'cheques'],
  '/cheques': ['cheques', 'credit-management'],
  '/retailers': ['retailers'],
  '/wholesalers': ['wholesalers'],
  '/drivers': ['drivers'],
  '/products': ['products', 'stock'],
  '/stock': ['stock', 'products'],
  '/expenses': ['expenses'],
  '/counter-sales': ['counter-sales'],
  '/counter-sale': ['counter-sales', 'stock'],
  '/driver-loads': ['driver-loads'],
};

/**
 * Get cache TTL for a route.
 */
const getCacheTTL = (url) => {
  const normalizedUrl = String(url || '').split('?')[0].replace(/\/+$/, '');
  for (const route of NO_CACHE_ROUTES) {
    if (normalizedUrl.startsWith(route)) return 0;
  }

  return CACHE_ROUTES[normalizedUrl] || 0;
};

/**
 * Invalidate related caches after mutation
 */
const invalidateRelatedCaches = (url) => {
  for (const [route, caches] of Object.entries(INVALIDATION_MAP)) {
    if (url.includes(route)) {
      caches.forEach(cache => invalidateCache(cache));
      return;
    }
  }
};

// Create axios instance
const api = axios.create({
  baseURL: API_URL,
  timeout: 60_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token and check cache
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    
    // For GET requests, check cache first
    if (config.method === 'get') {
      const ttl = getCacheTTL(config.url);
      if (ttl > 0) {
        const cached = getFromCache(config.url, config.params || {});
        if (cached !== null) {
          // Return an Axios-compatible response without opening a connection.
          config._cachedData = cached;
          config._fromCache = true;
          config.adapter = async () => ({
            data: cached,
            status: 200,
            statusText: 'OK',
            headers: {},
            config,
            request: null,
          });
        }
      }
    }
    
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Collapse identical concurrent GETs. Binary downloads and explicitly
// cancellable requests remain independent.
const rawGet = api.get.bind(api);
const inFlightGets = new Map();
const stableParams = (params = {}) => Object.keys(params)
  .sort()
  .map(key => `${key}=${JSON.stringify(params[key])}`)
  .join('&');

api.get = (url, config = {}) => {
  const canDedupe = config.dedupe !== false && !config.signal && (!config.responseType || config.responseType === 'json');
  if (!canDedupe) return rawGet(url, config);

  const sessionKey = localStorage.getItem('token') || 'anonymous';
  const key = `${sessionKey}|${url}|${stableParams(config.params)}|${config.responseType || 'json'}`;
  const existing = inFlightGets.get(key);
  if (existing) return existing;

  const request = rawGet(url, config).finally(() => {
    if (inFlightGets.get(key) === request) inFlightGets.delete(key);
  });
  inFlightGets.set(key, request);
  return request;
};

// Response interceptor to handle caching and errors
api.interceptors.response.use(
  (response) => {
    // Cache GET responses
    if (response.config.method === 'get' && !response.config._fromCache) {
      const ttl = getCacheTTL(response.config.url);
      if (ttl > 0) {
        setInCache(
          response.config.url, 
          response.config.params || {}, 
          response.data, 
          ttl
        );
      }
    }
    
    // Invalidate caches on mutations
    if (['post', 'put', 'delete', 'patch'].includes(response.config.method)) {
      invalidateRelatedCaches(response.config.url);
    }
    
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error.response?.data || error.message);
  }
);

/**
 * Cached GET - checks client cache before making request
 * Use this for frequently accessed data
 */
api.cachedGet = async (url, params = {}) => {
  const ttl = getCacheTTL(url);
  
  if (ttl > 0) {
    const cached = getFromCache(url, params);
    if (cached) {
      // Return cached data in same format as axios response
      return { data: cached, _fromCache: true };
    }
  }
  
  // Make request
  const response = await api.get(url, { params });
  
  // Cache response
  if (ttl > 0) {
    setInCache(url, params, response.data, ttl);
  }
  
  return response;
};

export default api;
