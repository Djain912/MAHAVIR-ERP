/**
 * Redis Cache Middleware - Production Ready
 * 
 * Automatically caches API responses based on configuration.
 * Includes cache invalidation on mutations (POST, PUT, DELETE).
 * 
 * Features:
 * - Automatic response caching for GET requests
 * - Smart cache key generation (includes query params)
 * - Cache invalidation on data mutations
 * - User-specific cache isolation
 * - Configurable TTL per route
 * - Cache bypass header support
 */

import cacheService, { DEFAULT_TTL, CACHE_PREFIXES } from '../services/cacheService.js';

// ========== CACHE CONFIGURATION ==========
// Define which routes should be cached and for how long

const CACHE_CONFIG = {
  // ===== STATIC/REFERENCE DATA (Cache longer - 30 mins) =====
  '/api/drivers': { 
    ttl: 1800,  // 30 minutes - drivers rarely change
    prefix: CACHE_PREFIXES.LIST,
    key: 'drivers',
    invalidateOn: ['driver']
  },
  '/api/drivers/stats': { 
    ttl: 900,  // 15 minutes
    prefix: CACHE_PREFIXES.STATS,
    key: 'driver-stats',
    invalidateOn: ['driver']
  },
  '/api/products': { 
    ttl: 1800,  // 30 minutes - products rarely change
    prefix: CACHE_PREFIXES.LIST,
    key: 'products',
    invalidateOn: ['product', 'stock']
  },
  '/api/retailers': { 
    ttl: 1800,  // 30 minutes - retailers rarely change
    prefix: CACHE_PREFIXES.LIST,
    key: 'retailers',
    invalidateOn: ['retailer']
  },
  '/api/wholesalers': { 
    ttl: 1800,  // 30 minutes - wholesalers rarely change
    prefix: CACHE_PREFIXES.LIST,
    key: 'wholesalers',
    invalidateOn: ['wholesaler']
  },

  // ===== STOCK DATA (Cache 10 mins) =====
  '/api/stock/available': { 
    ttl: 600,  // 10 minutes
    prefix: CACHE_PREFIXES.STOCK,
    key: 'available',
    invalidateOn: ['stock', 'product']
  },
  '/api/stock/available/summary': { 
    ttl: 600,  // 10 minutes
    prefix: CACHE_PREFIXES.SUMMARY,
    key: 'stock',
    invalidateOn: ['stock', 'product']
  },
  '/api/stock/stats': { 
    ttl: 600,  // 10 minutes
    prefix: CACHE_PREFIXES.STATS,
    key: 'stock-stats',
    invalidateOn: ['stock', 'product']
  },

  // ===== CREDIT MANAGEMENT - AGGRESSIVE CACHING (10 mins) =====
  '/api/credit-management': { 
    ttl: 600,  // 10 minutes - main credit records
    prefix: CACHE_PREFIXES.CREDIT,
    key: 'credit-records',
    invalidateOn: ['credit', 'collection']
  },
  '/api/credit-management/summary': { 
    ttl: 600,  // 10 minutes - summary updates with data
    prefix: CACHE_PREFIXES.SUMMARY,
    key: 'credit',
    invalidateOn: ['credit', 'collection']
  },
  '/api/credit-management/invoice-report': { 
    ttl: 600,  // 10 minutes - invoice report
    prefix: CACHE_PREFIXES.CREDIT,
    key: 'invoice-report',
    invalidateOn: ['credit', 'collection']
  },
  '/api/credit-management/all-ledger': { 
    ttl: 600,  // 10 minutes - all ledger entries
    prefix: CACHE_PREFIXES.CREDIT,
    key: 'all-ledger',
    invalidateOn: ['credit', 'collection']
  },
  '/api/credit-ledger': { 
    ttl: 600,  // 10 minutes - credit ledger
    prefix: CACHE_PREFIXES.CREDIT,
    key: 'credit-ledger',
    invalidateOn: ['credit', 'collection']
  },
  '/api/credit-ledger/summary': { 
    ttl: 600,  // 10 minutes
    prefix: CACHE_PREFIXES.SUMMARY,
    key: 'credit-ledger-summary',
    invalidateOn: ['credit', 'collection']
  },
  
  // ===== CHEQUES (5 mins - more frequent updates) =====
  '/api/cheques': { 
    ttl: 300,  // 5 minutes
    prefix: CACHE_PREFIXES.CHEQUE,
    key: 'cheques-list',
    invalidateOn: ['cheque']
  },
  '/api/cheques/summary': { 
    ttl: 300,  // 5 minutes
    prefix: CACHE_PREFIXES.SUMMARY,
    key: 'cheques',
    invalidateOn: ['cheque']
  },
  '/api/cheques/bounced': { 
    ttl: 300,  // 5 minutes
    prefix: CACHE_PREFIXES.CHEQUE,
    key: 'bounced-cheques',
    invalidateOn: ['cheque']
  },
  
  // ===== EXPENSES (10 mins) =====
  '/api/expenses': { 
    ttl: 600,  // 10 minutes
    prefix: CACHE_PREFIXES.LIST,
    key: 'expenses-list',
    invalidateOn: ['expense']
  },
  '/api/expenses/summary': { 
    ttl: 600,  // 10 minutes
    prefix: CACHE_PREFIXES.SUMMARY,
    key: 'expenses',
    invalidateOn: ['expense']
  },
  
  // ===== DISPATCHES (5 mins) =====
  '/api/dispatches': { 
    ttl: 300,  // 5 minutes
    prefix: CACHE_PREFIXES.LIST,
    key: 'dispatches',
    invalidateOn: ['dispatch']
  },
  '/api/dispatches/stats': { 
    ttl: 300,  // 5 minutes
    prefix: CACHE_PREFIXES.STATS,
    key: 'dispatch-stats',
    invalidateOn: ['dispatch']
  },
  '/api/sales/stats': { 
    ttl: 300,  // 5 minutes
    prefix: CACHE_PREFIXES.STATS,
    key: 'sales-stats',
    invalidateOn: ['sale']
  },
  '/api/attendance/daily': { 
    ttl: 300,  // 5 minutes
    prefix: CACHE_PREFIXES.LIST,
    key: 'attendance',
    invalidateOn: ['attendance']
  },

  // ===== COUNTER SALE DATA (15 mins) =====
  '/api/counter-sale/products': { 
    ttl: 900,  // 15 minutes - products don't change often
    prefix: CACHE_PREFIXES.LIST,
    key: 'counter-products',
    invalidateOn: ['product']
  },
  '/api/counter-sales/products': { 
    ttl: 900,  // 15 minutes
    prefix: CACHE_PREFIXES.LIST,
    key: 'counter-products-2',
    invalidateOn: ['product']
  },
  '/api/counter-sales/summary': { 
    ttl: 300,  // 5 minutes
    prefix: CACHE_PREFIXES.SUMMARY,
    key: 'counter-summary',
    invalidateOn: ['counter-sale']
  },

  // NOTE: /api/driver-loads removed from caching - needs real-time data
  // Driver load builder requires fresh data for proper workflow
  
  // ===== CASH COLLECTIONS (5 mins) =====
  '/api/cash-collections': { 
    ttl: 300,  // 5 minutes - collections list
    prefix: CACHE_PREFIXES.COLLECTION,
    key: 'collections-list',
    invalidateOn: ['collection']
  },
  '/api/cash-collections/cash-allocations': { 
    ttl: 300,  // 5 minutes
    prefix: CACHE_PREFIXES.COLLECTION,
    key: 'cash-allocations',
    invalidateOn: ['collection']
  },
  '/api/cash-collections/rgb-stats': { 
    ttl: 300,  // 5 minutes
    prefix: CACHE_PREFIXES.STATS,
    key: 'rgb-stats',
    invalidateOn: ['collection']
  },
  
  // ===== BUSINESS ANALYTICS =====
  '/api/business-analytics': { 
    ttl: DEFAULT_TTL.MEDIUM, 
    prefix: CACHE_PREFIXES.STATS,
    key: 'business-analytics',
    invalidateOn: ['sale', 'collection', 'expense']
  }
};

// ========== NO CACHE LIST ==========
// These endpoints should NEVER be cached - they need real-time data
// Used for dynamic workflows where stale data causes confusion
const NO_CACHE_ROUTES = [
  // Driver Load Builder - all these need real-time data
  '/api/driver-loads/drivers',          // Drivers for assignment dropdown
  '/api/driver-loads/parties',          // Parties for manual products
  '/api/driver-loads/products',         // Products for manual assignment
  '/api/driver-loads/available-counter-sales', // Counter sales available for assignment
  '/api/driver-loads/unassigned-counter-sales',
  '/api/driver-loads/stats',
  
  // Picklist endpoints - need current status
  '/api/picklists-extracted',           // Picklist list and status
  
  // Counter sale orders - status changes frequently
  '/api/counter-sale-orders',
  
  // Individual driver load details
  '/api/driver-loads/',                 // Matches /api/driver-loads/:id
  
  // Any finalize/assign operations
  '/api/driver-loads/assign',
  '/api/driver-loads/finalize',
  
  // Credit ledger - customer/invoice specific routes have URL params
  // that are NOT included in cache keys, causing cross-customer cache pollution
  '/api/credit-ledger/customer/',       // Customer-specific ledger
  '/api/credit-ledger/invoice/',        // Invoice-specific details
  '/api/credit-ledger/outstanding-invoices', // Customer-specific
  '/api/credit-ledger/paid-invoices',   // Customer-specific
  '/api/credit-ledger/driver/',         // Driver-specific
];

/**
 * Check if a route should skip caching entirely
 */
const shouldSkipCache = (path) => {
  return NO_CACHE_ROUTES.some(route => {
    // Exact match or starts with (for dynamic routes like /api/driver-loads/:id)
    return path === route || path.startsWith(route);
  });
};

// Routes that should trigger cache invalidation when called with POST/PUT/DELETE
const INVALIDATION_TRIGGERS = {
  '/api/drivers': ['driver'],
  '/api/products': ['product', 'stock'],
  '/api/retailers': ['retailer'],
  '/api/wholesalers': ['wholesaler'],
  '/api/stock': ['stock', 'product'],
  '/api/cash-collections': ['collection', 'credit', 'cheque'],
  '/api/credit-management': ['credit', 'collection'],
  '/api/credit-ledger': ['credit', 'collection'],
  '/api/cheques': ['cheque', 'collection'],
  '/api/expenses': ['expense'],
  '/api/driver-loads': ['load', 'stock', 'collection'],
  '/api/counter-sale': ['order', 'stock'],
  '/api/counter-sales': ['order', 'stock'],
  '/api/picklists': ['load', 'stock'],
  '/api/picklists-extracted': ['load', 'stock'],
  '/api/dispatches': ['load', 'stock'],
  '/api/attendance': ['attendance', 'driver'],
  '/api/salary': ['driver'],
  '/api/purchase-bills': ['stock', 'product']
};

/**
 * Generate a unique cache key for the request
 */
const generateCacheKey = (req, config) => {
  const baseKey = `${config.prefix}${config.key}`;
  
  // Include full request path to prevent cross-resource cache pollution
  // e.g., /api/credit-ledger/customer/123 vs /api/credit-ledger/customer/456
  const pathKey = `:path:${req.path}`;
  
  // Include query parameters in key for unique caching
  const queryString = Object.keys(req.query).length > 0 
    ? `:${JSON.stringify(req.query)}` 
    : '';
  
  // Include user ID for user-specific caching if needed
  const userId = req.user?.id ? `:user:${req.user.id}` : '';
  
  return `${baseKey}${pathKey}${queryString}${userId}`;
};

/**
 * Find matching cache configuration for a route
 */
const findCacheConfig = (path) => {
  // Exact match first
  if (CACHE_CONFIG[path]) {
    return { path, config: CACHE_CONFIG[path] };
  }
  
  // Try to find a prefix match
  for (const [configPath, config] of Object.entries(CACHE_CONFIG)) {
    if (path.startsWith(configPath)) {
      return { path: configPath, config };
    }
  }
  
  return null;
};

/**
 * Main cache middleware
 */
export const redisCacheMiddleware = async (req, res, next) => {
  // ⚠️ CACHE TEMPORARILY DISABLED - remove this return to re-enable
  return next();
  // Only cache GET requests
  if (req.method !== 'GET') {
    // For mutations, trigger cache invalidation
    if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
      // Hook into response to invalidate cache after successful mutation
      const originalJson = res.json.bind(res);
      res.json = async (data) => {
        // Invalidate related caches after successful mutation
        if (res.statusCode >= 200 && res.statusCode < 300) {
          await invalidateCacheForRoute(req.path);
        }
        return originalJson(data);
      };
    }
    return next();
  }

  // Check for cache bypass header
  if (req.headers['x-cache-bypass'] === 'true') {
    return next();
  }

  // Check NO_CACHE list - these endpoints should never be cached
  if (shouldSkipCache(req.path)) {
    res.set('X-Cache', 'SKIP');
    return next();
  }

  // Find matching cache configuration
  const cacheMatch = findCacheConfig(req.path);
  if (!cacheMatch) {
    return next();
  }

  const { config } = cacheMatch;
  const cacheKey = generateCacheKey(req, config);

  try {
    // Try to get from cache
    const cachedData = await cacheService.get(cacheKey);
    
    if (cachedData) {
      // Cache HIT - Log for debugging
      console.log(`⚡ CACHE HIT: ${req.path} (${cacheKey})`);
      res.set('X-Cache', 'HIT');
      res.set('X-Cache-Key', cacheKey);
      // Add browser cache headers - let browser cache for 60 seconds
      res.set('Cache-Control', `public, max-age=60, stale-while-revalidate=${config.ttl}`);
      res.set('ETag', `"${Buffer.from(JSON.stringify(cachedData)).length}"`);
      return res.json(cachedData);
    }

    // Cache MISS - proceed with request and cache response
    console.log(`💾 CACHE MISS: ${req.path} (${cacheKey})`);
    res.set('X-Cache', 'MISS');
    // Add browser cache headers even for fresh data
    res.set('Cache-Control', `public, max-age=60, stale-while-revalidate=${config.ttl}`);
    
    // Override res.json to cache the response
    const originalJson = res.json.bind(res);
    res.json = async (data) => {
      // Only cache successful responses
      if (res.statusCode >= 200 && res.statusCode < 300) {
        await cacheService.set(cacheKey, data, config.ttl);
      }
      return originalJson(data);
    };

    next();
  } catch (error) {
    console.error('❌ Cache middleware error:', error.message);
    // Continue without caching on error
    next();
  }
};

/**
 * Invalidate cache for a specific route
 */
const invalidateCacheForRoute = async (path) => {
  // Find which entity types to invalidate based on the route
  for (const [routePrefix, entityTypes] of Object.entries(INVALIDATION_TRIGGERS)) {
    if (path.startsWith(routePrefix)) {
      for (const entityType of entityTypes) {
        await cacheService.invalidateEntity(entityType);
      }
      break;
    }
  }
};

/**
 * Manual cache invalidation endpoint handler
 */
export const invalidateCacheHandler = async (req, res) => {
  try {
    const { pattern, entity, all } = req.body;

    if (all === true) {
      await cacheService.flushAll();
      return res.json({ success: true, message: 'All cache cleared' });
    }

    if (pattern) {
      const count = await cacheService.invalidatePattern(pattern);
      return res.json({ success: true, message: `Invalidated ${count} keys matching "${pattern}"` });
    }

    if (entity) {
      const count = await cacheService.invalidateEntity(entity);
      return res.json({ success: true, message: `Invalidated ${count} keys for entity "${entity}"` });
    }

    return res.status(400).json({ success: false, message: 'Provide pattern, entity, or all=true' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Cache statistics endpoint handler
 */
export const cacheStatsHandler = async (req, res) => {
  try {
    const health = await cacheService.healthCheck();
    return res.json({
      success: true,
      data: health
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Cache decorator for service functions
 * Use this to wrap service functions with caching
 * 
 * Example:
 *   const cachedGetDrivers = withCache('list:drivers', getAllDrivers, 300);
 */
export const withCache = (key, fn, ttl = DEFAULT_TTL.MEDIUM) => {
  return async (...args) => {
    const cacheKey = typeof key === 'function' ? key(...args) : key;
    
    const { data, fromCache } = await cacheService.getOrSet(
      cacheKey,
      () => fn(...args),
      ttl
    );

    return data;
  };
};

export default redisCacheMiddleware;
