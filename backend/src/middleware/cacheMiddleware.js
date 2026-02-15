/**
 * Simple In-Memory Cache Middleware
 * Caches API responses for frequently accessed static data
 * Improves response time by avoiding repeated DB queries
 */

// Simple in-memory cache store
const cache = new Map();

// Cache configuration
const CACHE_CONFIG = {
  // Static data - longer TTL (Time To Live)
  '/api/drivers': { ttl: 5 * 60 * 1000, key: 'drivers' },                    // 5 minutes
  '/api/products': { ttl: 10 * 60 * 1000, key: 'products' },                 // 10 minutes
  '/api/retailers': { ttl: 5 * 60 * 1000, key: 'retailers' },                // 5 minutes
  '/api/wholesalers': { ttl: 5 * 60 * 1000, key: 'wholesalers' },            // 5 minutes
  '/api/stock/available/summary': { ttl: 2 * 60 * 1000, key: 'stock-summary' }, // 2 minutes
  
  // Dynamic data - shorter TTL
  '/api/credit-management/summary': { ttl: 60 * 1000, key: 'credit-summary' }, // 1 minute
};

/**
 * Get cache entry
 */
const getCache = (key) => {
  const entry = cache.get(key);
  if (!entry) return null;
  
  // Check if expired
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  
  return entry.data;
};

/**
 * Set cache entry
 */
const setCache = (key, data, ttl) => {
  cache.set(key, {
    data,
    expiresAt: Date.now() + ttl,
    cachedAt: new Date().toISOString()
  });
};

/**
 * Clear specific cache or all cache
 */
export const clearCache = (key = null) => {
  if (key) {
    cache.delete(key);
    console.log(`🗑️ Cache cleared: ${key}`);
  } else {
    cache.clear();
    console.log('🗑️ All cache cleared');
  }
};

/**
 * Clear caches related to a specific entity type
 * Call this after create/update/delete operations
 */
export const invalidateCache = (entityType) => {
  const invalidations = {
    driver: ['drivers'],
    product: ['products', 'stock-summary'],
    retailer: ['retailers'],
    wholesaler: ['wholesalers'],
    stock: ['stock-summary'],
    credit: ['credit-summary'],
  };
  
  const keysToInvalidate = invalidations[entityType] || [];
  keysToInvalidate.forEach(key => cache.delete(key));
  
  if (keysToInvalidate.length > 0) {
    console.log(`🔄 Cache invalidated for ${entityType}: ${keysToInvalidate.join(', ')}`);
  }
};

/**
 * Cache middleware - caches GET requests for configured routes
 * TEMPORARY: CACHING DISABLED FOR DEBUGGING
 */
export const cacheMiddleware = (req, res, next) => {
  // CACHING DISABLED - Skip all cache logic
  return next();
  
  // ORIGINAL CODE (commented out):
  // // Only cache GET requests
  // if (req.method !== 'GET') {
  //   return next();
  // }
  // 
  // // Check if this route should be cached
  // const config = CACHE_CONFIG[req.path];
  // if (!config) {
  //   return next();
  // }
  // 
  // // Generate cache key (include query params for unique keys)
  // const queryString = Object.keys(req.query).length > 0 
  //   ? JSON.stringify(req.query) 
  //   : '';
  // const cacheKey = `${config.key}:${queryString}`;
  // 
  // // Check cache
  // const cachedData = getCache(cacheKey);
  // if (cachedData) {
  //   console.log(`⚡ Cache HIT: ${req.path}`);
  //   return res.json(cachedData);
  // }
  // 
  // console.log(`🔍 Cache MISS: ${req.path}`);
  // 
  // // Store original json method
  // const originalJson = res.json.bind(res);
  // 
  // // Override json to cache the response
  // res.json = (data) => {
  //   // Only cache successful responses
  //   if (res.statusCode >= 200 && res.statusCode < 300) {
  //     setCache(cacheKey, data, config.ttl);
  //     console.log(`💾 Cached: ${req.path} (TTL: ${config.ttl / 1000}s)`);
  //   }
  //   return originalJson(data);
  // };
  // 
  // next();
};

/**
 * Get cache stats
 */
export const getCacheStats = () => {
  const stats = {
    totalEntries: cache.size,
    entries: []
  };
  
  cache.forEach((value, key) => {
    stats.entries.push({
      key,
      cachedAt: value.cachedAt,
      expiresAt: new Date(value.expiresAt).toISOString(),
      expired: Date.now() > value.expiresAt
    });
  });
  
  return stats;
};

export default cacheMiddleware;
