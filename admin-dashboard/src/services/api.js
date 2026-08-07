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

console.log('🌐 Admin Dashboard API URL:', API_URL);

// Cache configuration per route prefix
const CACHE_ROUTES = {
  '/credit-management': TTL.LONG,      // 10 minutes
  '/credit-ledger': TTL.LONG,          // 10 minutes
  '/retailers': TTL.VERY_LONG,          // 30 minutes
  '/wholesalers': TTL.VERY_LONG,        // 30 minutes
  '/drivers': TTL.VERY_LONG,            // 30 minutes
  '/products': TTL.VERY_LONG,           // 30 minutes
  '/stock': TTL.MEDIUM,                 // 5 minutes
  '/cheques': TTL.MEDIUM,               // 5 minutes
  '/expenses': TTL.MEDIUM,              // 5 minutes
  '/cash-collections': TTL.MEDIUM,      // 5 minutes
  '/counter-sales': TTL.MEDIUM,         // 5 minutes
  '/attendance': TTL.MEDIUM,            // 5 minutes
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
 * Get cache TTL for a route
 * TEMPORARY: ALL CACHING DISABLED FOR DEBUGGING
 */
const getCacheTTL = (url) => {
  return 0; // CACHING DISABLED - All routes skip cache
  
  // ORIGINAL CODE (commented out):
  // // Check if route should skip cache
  // for (const route of NO_CACHE_ROUTES) {
  //   if (url.includes(route)) return 0;
  // }
  // 
  // // Find matching cache route
  // for (const [route, ttl] of Object.entries(CACHE_ROUTES)) {
  //   if (url.includes(route)) return ttl;
  // }
  // 
  // return 0; // No cache by default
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
        if (cached) {
          // Return cached data by throwing "cache hit" which we'll handle
          config._cachedData = cached;
          config._fromCache = true;
        }
      }
    }
    
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle caching and errors
api.interceptors.response.use(
  (response) => {
    // Cache GET responses
    if (response.config.method === 'get') {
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
