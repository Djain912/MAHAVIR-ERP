/**
 * Authentication Middleware
 * Verifies JWT tokens and protects routes
 */

import { verifyToken } from '../utils/jwtUtils.js';
import { errorResponse } from '../utils/response.js';
import Driver from '../models/Driver.js';

const AUTH_USER_CACHE_TTL_MS = 15 * 1000;
const AUTH_USER_CACHE_MAX = 500;
const authUserCache = new Map();

export const invalidateAuthUserCache = (userId) => {
  if (userId) authUserCache.delete(String(userId));
};

const getActiveUser = async (userId) => {
  const key = String(userId);
  const cached = authUserCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.user;
  if (cached) authUserCache.delete(key);

  const user = await Driver.findById(userId).select('-password');
  if (user?.active) {
    if (!authUserCache.has(key) && authUserCache.size >= AUTH_USER_CACHE_MAX) {
      authUserCache.delete(authUserCache.keys().next().value);
    }
    authUserCache.set(key, { user, expiresAt: Date.now() + AUTH_USER_CACHE_TTL_MS });
  }
  return user;
};

/**
 * Verify JWT token from Authorization header
 */
export const authenticate = async (req, res, next) => {
  try {
    // Get token from Authorization header
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return errorResponse(res, 401, 'No token provided. Authorization denied.');
    }
    
    const token = authHeader.split(' ')[1];
    
    // Verify token
    const decoded = verifyToken(token);
    
    // Check if user still exists
    const user = await getActiveUser(decoded.id);
    
    if (!user) {
      return errorResponse(res, 401, 'User not found. Token invalid.');
    }
    
    if (!user.active) {
      return errorResponse(res, 401, 'User account is deactivated.');
    }
    
    // Attach user to request object
    req.user = user;
    next();
  } catch (error) {
    console.error('❌ Authentication error:', error.message);
    return errorResponse(res, 401, error.message || 'Token verification failed.');
  }
};

/**
 * Authorize specific roles
 * @param  {...String} roles - Allowed roles
 */
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return errorResponse(res, 401, 'Authentication required.');
    }
    
    if (!roles.includes(req.user.role)) {
      return errorResponse(res, 403, `Access denied. ${roles.join(',') || 'Unknown'} role required.`);
    }
    
    next();
  };
};

/**
 * Optional authentication - doesn't fail if no token
 * Useful for endpoints that work both authenticated and unauthenticated
 */
export const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const decoded = verifyToken(token);
      const user = await getActiveUser(decoded.id);
      
      if (user && user.active) {
        req.user = user;
      }
    }
    
    next();
  } catch (error) {
    // Continue without authentication
    next();
  }
};
