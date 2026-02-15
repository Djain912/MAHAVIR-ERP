/**
 * Cache Service - Professional Redis Caching Layer
 * 
 * Features:
 * - Automatic serialization/deserialization
 * - TTL (Time-To-Live) support
 * - Cache invalidation by key patterns
 * - Fallback to in-memory cache if Redis unavailable
 * - Cache statistics tracking
 * - Batch operations support
 * 
 * Usage:
 *   await cacheService.set('key', data, 300); // Cache for 5 minutes
 *   const data = await cacheService.get('key');
 *   await cacheService.invalidate('users:*'); // Invalidate all user caches
 */

import redisClient from '../config/redis.js';

// In-memory fallback cache
const memoryCache = new Map();
const memoryCacheExpiry = new Map();

// Cache statistics
const stats = {
  hits: 0,
  misses: 0,
  sets: 0,
  deletes: 0,
  errors: 0,
  fallbackUsed: 0
};

// Default TTL values (in seconds)
const DEFAULT_TTL = {
  SHORT: 60,           // 1 minute - for frequently changing data
  MEDIUM: 300,         // 5 minutes - for semi-static data
  LONG: 900,           // 15 minutes - for static data
  VERY_LONG: 3600,     // 1 hour - for rarely changing data
  DAY: 86400           // 24 hours - for static reference data
};

// Cache key prefixes for organization
const CACHE_PREFIXES = {
  DRIVER: 'driver:',
  PRODUCT: 'product:',
  RETAILER: 'retailer:',
  WHOLESALER: 'wholesaler:',
  COLLECTION: 'collection:',
  STOCK: 'stock:',
  CREDIT: 'credit:',
  CHEQUE: 'cheque:',
  LOAD: 'load:',
  ORDER: 'order:',
  STATS: 'stats:',
  LIST: 'list:',
  SUMMARY: 'summary:'
};

class CacheService {
  constructor() {
    this.isRedisAvailable = false;
    this.initializeRedis();
  }

  /**
   * Initialize Redis connection
   */
  async initializeRedis() {
    try {
      await redisClient.connect();
      this.isRedisAvailable = redisClient.isReady();
      console.log(`📦 Cache Service: Redis ${this.isRedisAvailable ? 'connected' : 'unavailable, using memory fallback'}`);
    } catch (error) {
      console.warn('⚠️ Cache Service: Redis unavailable, using in-memory fallback');
      this.isRedisAvailable = false;
    }
  }

  /**
   * Generate a cache key with prefix
   */
  generateKey(prefix, ...parts) {
    return `${prefix}${parts.join(':')}`;
  }

  /**
   * Set a value in cache
   * @param {string} key - Cache key
   * @param {any} value - Value to cache (will be JSON stringified)
   * @param {number} ttl - Time to live in seconds (default: 5 minutes)
   */
  async set(key, value, ttl = DEFAULT_TTL.MEDIUM) {
    // ⚠️ CACHE TEMPORARILY DISABLED - remove this return to re-enable
    return true;
    try {
      const serialized = JSON.stringify(value);

      if (this.isRedisAvailable && redisClient.isReady()) {
        const client = await redisClient.getClient();
        await client.setEx(key, ttl, serialized);
      } else {
        // Fallback to memory cache
        memoryCache.set(key, serialized);
        memoryCacheExpiry.set(key, Date.now() + (ttl * 1000));
        stats.fallbackUsed++;
      }

      stats.sets++;
      return true;
    } catch (error) {
      stats.errors++;
      console.error(`❌ Cache SET error for key ${key}:`, error.message);
      
      // Fallback to memory
      try {
        memoryCache.set(key, JSON.stringify(value));
        memoryCacheExpiry.set(key, Date.now() + (ttl * 1000));
        return true;
      } catch (e) {
        return false;
      }
    }
  }

  /**
   * Get a value from cache
   * @param {string} key - Cache key
   * @returns {any} Parsed value or null if not found
   */
  async get(key) {
    // ⚠️ CACHE TEMPORARILY DISABLED - remove this return to re-enable
    return null;
    try {
      let value = null;

      if (this.isRedisAvailable && redisClient.isReady()) {
        const client = await redisClient.getClient();
        value = await client.get(key);
      } else {
        // Fallback to memory cache
        const expiry = memoryCacheExpiry.get(key);
        if (expiry && Date.now() > expiry) {
          memoryCache.delete(key);
          memoryCacheExpiry.delete(key);
          value = null;
        } else {
          value = memoryCache.get(key);
        }
        stats.fallbackUsed++;
      }

      if (value) {
        stats.hits++;
        return JSON.parse(value);
      } else {
        stats.misses++;
        return null;
      }
    } catch (error) {
      stats.errors++;
      stats.misses++;
      console.error(`❌ Cache GET error for key ${key}:`, error.message);
      return null;
    }
  }

  /**
   * Delete a specific key from cache
   * @param {string} key - Cache key to delete
   */
  async delete(key) {
    try {
      if (this.isRedisAvailable && redisClient.isReady()) {
        const client = await redisClient.getClient();
        await client.del(key);
      }
      
      // Also clear from memory fallback
      memoryCache.delete(key);
      memoryCacheExpiry.delete(key);
      
      stats.deletes++;
      return true;
    } catch (error) {
      stats.errors++;
      console.error(`❌ Cache DELETE error for key ${key}:`, error.message);
      return false;
    }
  }

  /**
   * Delete all keys matching a pattern
   * @param {string} pattern - Pattern to match (e.g., 'driver:*')
   */
  async invalidatePattern(pattern) {
    try {
      let deletedCount = 0;

      if (this.isRedisAvailable && redisClient.isReady()) {
        const client = await redisClient.getClient();
        
        // Use SCAN to find matching keys (safer than KEYS for production)
        let cursor = 0;
        do {
          const result = await client.scan(cursor, { MATCH: pattern, COUNT: 100 });
          cursor = result.cursor;
          
          if (result.keys.length > 0) {
            await client.del(result.keys);
            deletedCount += result.keys.length;
          }
        } while (cursor !== 0);
      }

      // Clear matching keys from memory fallback
      const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
      for (const key of memoryCache.keys()) {
        if (regex.test(key)) {
          memoryCache.delete(key);
          memoryCacheExpiry.delete(key);
          deletedCount++;
        }
      }

      stats.deletes += deletedCount;
      console.log(`🗑️ Cache: Invalidated ${deletedCount} keys matching "${pattern}"`);
      return deletedCount;
    } catch (error) {
      stats.errors++;
      console.error(`❌ Cache INVALIDATE error for pattern ${pattern}:`, error.message);
      return 0;
    }
  }

  /**
   * Invalidate cache by entity type
   * Clears all related caches when data changes
   */
  async invalidateEntity(entityType, entityId = null) {
    const patterns = {
      driver: ['driver:*', 'list:drivers*', 'stats:driver*', 'list:driver-loads*'],
      product: ['product:*', 'list:products*', 'stock:*', 'summary:stock*', 'list:counter-products*'],
      retailer: ['retailer:*', 'list:retailers*'],
      wholesaler: ['wholesaler:*', 'list:wholesalers*'],
      collection: ['collection:*', 'stats:collection*', 'summary:day*', 'summary:credit*', 'stats:rgb*', 'list:cash*'],
      stock: ['stock:*', 'summary:stock*', 'product:*', 'stats:stock*'],
      credit: ['credit:*', 'summary:credit*', 'summary:credit-ledger*'],
      cheque: ['cheque:*', 'summary:cheque*'],
      load: ['load:*', 'list:loads*', 'list:driver-loads*', 'stock:*'],
      order: ['order:*', 'list:orders*', 'list:counter*', 'summary:counter*', 'stock:*'],
      expense: ['expense:*', 'list:expense*', 'summary:expense*']
    };

    const patternsToInvalidate = patterns[entityType] || [];
    
    let totalDeleted = 0;
    for (const pattern of patternsToInvalidate) {
      totalDeleted += await this.invalidatePattern(pattern);
    }

    // If specific entity ID provided, also delete that specific key
    if (entityId) {
      await this.delete(`${entityType}:${entityId}`);
      totalDeleted++;
    }

    console.log(`🔄 Cache invalidated for entity "${entityType}": ${totalDeleted} keys cleared`);
    return totalDeleted;
  }

  /**
   * Get or set cache (cache-aside pattern)
   * If cache exists, return it. Otherwise, execute fetcher and cache result.
   * 
   * @param {string} key - Cache key
   * @param {Function} fetcher - Async function to fetch data if not cached
   * @param {number} ttl - Time to live in seconds
   */
  async getOrSet(key, fetcher, ttl = DEFAULT_TTL.MEDIUM) {
    // Try to get from cache first
    const cached = await this.get(key);
    if (cached !== null) {
      return { data: cached, fromCache: true };
    }

    // Fetch fresh data
    const data = await fetcher();
    
    // Cache the result
    if (data !== null && data !== undefined) {
      await this.set(key, data, ttl);
    }

    return { data, fromCache: false };
  }

  /**
   * Batch get multiple keys
   * @param {string[]} keys - Array of cache keys
   */
  async mget(keys) {
    try {
      if (this.isRedisAvailable && redisClient.isReady()) {
        const client = await redisClient.getClient();
        const values = await client.mGet(keys);
        return values.map(v => v ? JSON.parse(v) : null);
      } else {
        // Fallback to memory
        return keys.map(key => {
          const expiry = memoryCacheExpiry.get(key);
          if (expiry && Date.now() > expiry) {
            memoryCache.delete(key);
            memoryCacheExpiry.delete(key);
            return null;
          }
          const value = memoryCache.get(key);
          return value ? JSON.parse(value) : null;
        });
      }
    } catch (error) {
      stats.errors++;
      return keys.map(() => null);
    }
  }

  /**
   * Batch set multiple key-value pairs
   * @param {Object} keyValuePairs - Object of key: value pairs
   * @param {number} ttl - Time to live in seconds
   */
  async mset(keyValuePairs, ttl = DEFAULT_TTL.MEDIUM) {
    try {
      const entries = Object.entries(keyValuePairs);
      
      if (this.isRedisAvailable && redisClient.isReady()) {
        const client = await redisClient.getClient();
        const pipeline = client.multi();
        
        for (const [key, value] of entries) {
          pipeline.setEx(key, ttl, JSON.stringify(value));
        }
        
        await pipeline.exec();
      } else {
        // Fallback to memory
        for (const [key, value] of entries) {
          memoryCache.set(key, JSON.stringify(value));
          memoryCacheExpiry.set(key, Date.now() + (ttl * 1000));
        }
      }

      stats.sets += entries.length;
      return true;
    } catch (error) {
      stats.errors++;
      return false;
    }
  }

  /**
   * Get cache statistics
   */
  getStats() {
    const hitRate = stats.hits + stats.misses > 0
      ? ((stats.hits / (stats.hits + stats.misses)) * 100).toFixed(2)
      : 0;

    return {
      ...stats,
      hitRate: `${hitRate}%`,
      redisConnected: this.isRedisAvailable && redisClient.isReady(),
      memoryCacheSize: memoryCache.size
    };
  }

  /**
   * Clear all cache (use carefully!)
   */
  async flushAll() {
    try {
      if (this.isRedisAvailable && redisClient.isReady()) {
        const client = await redisClient.getClient();
        await client.flushDb();
      }
      
      memoryCache.clear();
      memoryCacheExpiry.clear();
      
      console.log('🗑️ Cache: Flushed all cache');
      return true;
    } catch (error) {
      console.error('❌ Cache FLUSH error:', error.message);
      return false;
    }
  }

  /**
   * Get cache health status
   */
  async healthCheck() {
    const redisHealth = await redisClient.healthCheck();
    return {
      redis: redisHealth,
      stats: this.getStats(),
      fallbackActive: !this.isRedisAvailable
    };
  }
}

// Export singleton instance
const cacheService = new CacheService();

// Export utilities
export { DEFAULT_TTL, CACHE_PREFIXES };
export default cacheService;
