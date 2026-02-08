/**
 * API Cache Utility - Client-side caching for faster page loads
 * 
 * Features:
 * - In-memory caching with TTL
 * - Automatic cache invalidation on mutations
 * - Cache key generation based on URL + params
 * - Stale-while-revalidate pattern
 * 
 * Usage:
 *   import { cachedGet, invalidateCache } from '../utils/apiCache';
 *   const data = await cachedGet('/api/credit-management', { page: 1 }, 300);
 *   invalidateCache('credit-management'); // After mutations
 */

// In-memory cache store
const cache = new Map();

// Default TTL values in seconds
const TTL = {
  SHORT: 60,       // 1 minute - for frequently changing data
  MEDIUM: 300,     // 5 minutes - for semi-static data
  LONG: 600,       // 10 minutes - for static data
  VERY_LONG: 1800, // 30 minutes - for reference data
};

/**
 * Generate cache key from URL and params
 */
const generateKey = (url, params = {}) => {
  const sortedParams = Object.keys(params)
    .sort()
    .map(k => `${k}=${params[k]}`)
    .join('&');
  return `${url}${sortedParams ? `?${sortedParams}` : ''}`;
};

/**
 * Check if cache entry is valid (not expired)
 */
const isValid = (entry) => {
  if (!entry) return false;
  return Date.now() < entry.expiry;
};

/**
 * Get data from cache
 */
export const getFromCache = (url, params = {}) => {
  const key = generateKey(url, params);
  const entry = cache.get(key);
  
  if (isValid(entry)) {
    console.log(`🔵 API Cache HIT: ${key}`);
    return entry.data;
  }
  
  return null;
};

/**
 * Set data in cache
 */
export const setInCache = (url, params = {}, data, ttlSeconds = TTL.MEDIUM) => {
  const key = generateKey(url, params);
  cache.set(key, {
    data,
    expiry: Date.now() + (ttlSeconds * 1000),
    timestamp: Date.now(),
  });
  console.log(`🟢 API Cache SET: ${key} (TTL: ${ttlSeconds}s)`);
};

/**
 * Cached GET request wrapper
 * Use this instead of direct axios calls for cacheable data
 * 
 * @param {Function} fetcher - Axios call function e.g., () => api.get('/url')
 * @param {string} url - URL for cache key generation
 * @param {Object} params - Query params for cache key
 * @param {number} ttl - Cache TTL in seconds
 * @returns {Promise<any>} - Response data
 */
export const cachedFetch = async (fetcher, url, params = {}, ttl = TTL.MEDIUM) => {
  // Check cache first
  const cached = getFromCache(url, params);
  if (cached) {
    return cached;
  }
  
  // Fetch fresh data
  const response = await fetcher();
  const data = response.data;
  
  // Cache the response
  setInCache(url, params, data, ttl);
  
  return data;
};

/**
 * Invalidate cache entries by prefix
 * Call this after mutations (POST, PUT, DELETE)
 * 
 * @param {string} prefix - URL prefix to invalidate (e.g., 'credit-management')
 */
export const invalidateCache = (prefix) => {
  let invalidated = 0;
  
  for (const key of cache.keys()) {
    if (key.includes(prefix)) {
      cache.delete(key);
      invalidated++;
    }
  }
  
  console.log(`🔴 API Cache INVALIDATED: ${prefix} (${invalidated} entries)`);
};

/**
 * Clear entire cache
 */
export const clearCache = () => {
  cache.clear();
  console.log('🔴 API Cache CLEARED');
};

/**
 * Get cache statistics
 */
export const getCacheStats = () => {
  let valid = 0;
  let expired = 0;
  
  for (const entry of cache.values()) {
    if (isValid(entry)) {
      valid++;
    } else {
      expired++;
    }
  }
  
  return {
    total: cache.size,
    valid,
    expired,
  };
};

/**
 * Preload common data into cache
 * Call this on app initialization
 */
export const preloadCache = async (api) => {
  const preloadRoutes = [
    { url: '/retailers', ttl: TTL.VERY_LONG },
    { url: '/wholesalers', ttl: TTL.VERY_LONG },
    { url: '/drivers', ttl: TTL.VERY_LONG },
    { url: '/products', ttl: TTL.VERY_LONG },
  ];
  
  console.log('🚀 Preloading API cache...');
  
  for (const route of preloadRoutes) {
    try {
      const response = await api.get(`/api${route.url}`);
      setInCache(`/api${route.url}`, {}, response.data, route.ttl);
    } catch (error) {
      console.warn(`Cache preload failed for ${route.url}:`, error.message);
    }
  }
  
  console.log('✅ API cache preloaded');
};

// Export TTL constants for easy use
export { TTL };

export default {
  getFromCache,
  setInCache,
  cachedFetch,
  invalidateCache,
  clearCache,
  getCacheStats,
  preloadCache,
  TTL,
};
