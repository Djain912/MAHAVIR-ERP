/**
 * Rate Limiter Middleware using Redis
 * 
 * Production-ready rate limiting with:
 * - Sliding window algorithm
 * - Redis-backed for distributed systems
 * - In-memory fallback
 * - Customizable limits per route
 * - IP-based and user-based limiting
 */

import redisClient from '../config/redis.js';

// In-memory fallback for rate limiting
const memoryRateLimits = new Map();

// Default rate limit configurations
const RATE_LIMITS = {
  // Global limit - applies to all routes
  global: {
    windowMs: 60 * 1000,     // 1 minute window
    maxRequests: 10000,         // 100 requests per minute
    message: 'Too many requests, please try again later'
  },
  
  // Strict limit for auth routes
  auth: {
    windowMs: 15 * 60 * 1000, // 15 minute window
    maxRequests: 20,          // 20 requests per 15 minutes
    message: 'Too many login attempts, please try again later'
  },
  
  // Limit for write operations
  write: {
    windowMs: 60 * 1000,      // 1 minute window
    maxRequests: 1000,          // 30 writes per minute
    message: 'Too many write operations, please slow down'
  },
  
  // Limit for report generation
  reports: {
    windowMs: 60 * 1000,      // 1 minute window
    maxRequests: 10,          // 10 reports per minute
    message: 'Too many report requests, please wait'
  },

  // Relaxed limit for read operations
  read: {
    windowMs: 60 * 1000,      // 1 minute window
    maxRequests: 10000,         // 200 reads per minute
    message: 'Too many requests, please try again later'
  }
};

/**
 * Get the rate limit key for a request
 */
const getRateLimitKey = (req, type) => {
  const identifier = req.user?.id || req.ip || 'anonymous';
  return `ratelimit:${type}:${identifier}`;
};

/**
 * Check rate limit using Redis
 */
const checkRateLimitRedis = async (key, config) => {
  try {
    const client = await redisClient.getClient();
    const now = Date.now();
    const windowStart = now - config.windowMs;

    // Use Redis sorted set for sliding window
    const multi = client.multi();
    
    // Remove old entries outside the window
    multi.zRemRangeByScore(key, 0, windowStart);
    
    // Count current requests in window
    multi.zCard(key);
    
    // Add current request
    multi.zAdd(key, { score: now, value: `${now}` });
    
    // Set expiry on the key
    multi.expire(key, Math.ceil(config.windowMs / 1000));
    
    const results = await multi.exec();
    const currentCount = results[1]; // zCard result

    return {
      allowed: currentCount < config.maxRequests,
      current: currentCount + 1,
      limit: config.maxRequests,
      remaining: Math.max(0, config.maxRequests - currentCount - 1),
      resetTime: new Date(now + config.windowMs)
    };
  } catch (error) {
    console.error('❌ Rate limit Redis error:', error.message);
    // Fallback to memory-based rate limiting
    return checkRateLimitMemory(key, config);
  }
};

/**
 * Check rate limit using in-memory fallback
 */
const checkRateLimitMemory = (key, config) => {
  const now = Date.now();
  const windowStart = now - config.windowMs;

  // Get or create rate limit entry
  let entry = memoryRateLimits.get(key);
  
  if (!entry) {
    entry = { requests: [], lastCleanup: now };
    memoryRateLimits.set(key, entry);
  }

  // Clean up old requests
  if (now - entry.lastCleanup > 10000) { // Cleanup every 10 seconds
    entry.requests = entry.requests.filter(time => time > windowStart);
    entry.lastCleanup = now;
  }

  // Filter requests within window
  const requestsInWindow = entry.requests.filter(time => time > windowStart);
  
  // Check if limit exceeded
  const allowed = requestsInWindow.length < config.maxRequests;
  
  if (allowed) {
    entry.requests.push(now);
  }

  return {
    allowed,
    current: requestsInWindow.length + 1,
    limit: config.maxRequests,
    remaining: Math.max(0, config.maxRequests - requestsInWindow.length - 1),
    resetTime: new Date(now + config.windowMs)
  };
};

/**
 * Create rate limiter middleware
 * @param {string} type - Type of rate limit to apply (global, auth, write, reports)
 */
export const createRateLimiter = (type = 'global') => {
  const config = RATE_LIMITS[type] || RATE_LIMITS.global;

  return async (req, res, next) => {
    // Skip rate limiting for health checks
    if (req.path === '/health' || req.path === '/api/health') {
      return next();
    }

    const key = getRateLimitKey(req, type);

    try {
      let result;

      // Ordinary reads use the bounded in-process limiter by default. On the
      // current single Render instance this avoids a remote Redis round-trip
      // for every list and search request. Multi-instance deployments can opt
      // back into distributed read limiting with RATE_LIMIT_REDIS_READS=true.
      const useRedisForReads = process.env.RATE_LIMIT_REDIS_READS === 'true';
      if (redisClient.isReady() && (type !== 'read' || useRedisForReads)) {
        result = await checkRateLimitRedis(key, config);
      } else {
        result = checkRateLimitMemory(key, config);
      }

      // Set rate limit headers
      res.set('X-RateLimit-Limit', result.limit);
      res.set('X-RateLimit-Remaining', result.remaining);
      res.set('X-RateLimit-Reset', result.resetTime.toISOString());

      if (!result.allowed) {
        res.set('Retry-After', Math.ceil(config.windowMs / 1000));
        return res.status(429).json({
          success: false,
          message: config.message,
          retryAfter: Math.ceil(config.windowMs / 1000)
        });
      }

      next();
    } catch (error) {
      console.error('❌ Rate limiter error:', error.message);
      // On error, allow the request but log it
      next();
    }
  };
};

/**
 * Specific rate limiters for different route types
 */
export const globalRateLimiter = createRateLimiter('global');
export const authRateLimiter = createRateLimiter('auth');
export const writeRateLimiter = createRateLimiter('write');
export const reportsRateLimiter = createRateLimiter('reports');
export const readRateLimiter = createRateLimiter('read');

const limiterByType = {
  global: globalRateLimiter,
  auth: authRateLimiter,
  write: writeRateLimiter,
  reports: reportsRateLimiter,
  read: readRateLimiter
};

/**
 * Smart rate limiter that auto-detects request type
 */
export const smartRateLimiter = async (req, res, next) => {
  let type = 'global';

  // Determine rate limit type based on route and method
  if (req.path.includes('/auth') || req.path.includes('/login')) {
    type = 'auth';
  } else if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
    type = 'write';
  } else if (req.path.includes('/report') || req.path.includes('/export')) {
    type = 'reports';
  } else if (req.method === 'GET') {
    type = 'read';
  }

  return limiterByType[type](req, res, next);
};

// Cleanup memory rate limits periodically
setInterval(() => {
  const now = Date.now();
  const maxAge = 15 * 60 * 1000; // 15 minutes

  for (const [key, entry] of memoryRateLimits.entries()) {
    const oldestRequest = Math.min(...entry.requests);
    if (now - oldestRequest > maxAge) {
      memoryRateLimits.delete(key);
    }
  }
}, 60 * 1000); // Run every minute

export default smartRateLimiter;
