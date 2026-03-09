/**
 * Authentication Controller
 * Handles login and authentication for drivers/admins
 */

import * as driverService from '../services/driverService.js';
import Driver from '../models/Driver.js';
import bcrypt from 'bcrypt';
import { successResponse, errorResponse } from '../utils/response.js';

/**
 * Login - Authenticate driver/admin
 * POST /api/auth/login
 * Query param: ?type=admin or ?type=driver (default: driver)
 */
export const login = async (req, res, next) => {
  try {
    const { phone, password } = req.body;
    const loginType = req.query.type || 'driver'; // admin or driver
    
    const result = await driverService.authenticateDriver(phone, password);
    
    // Check if login type matches user role
    if (loginType === 'admin') {
      // Only Admin and Supervisor can access admin portal
      if (result.user.role !== 'Admin' && result.user.role !== 'Supervisor') {
        return errorResponse(res, 403, 'Access denied. Admin portal is only for administrators.');
      }
    } else if (loginType === 'driver') {
      // Only Drivers can access mobile app
      if (result.user.role !== 'Driver') {
        return errorResponse(res, 403, 'Access denied. This application is only for drivers.');
      }
    }
    
    return successResponse(res, 200, 'Login successful', result);
  } catch (error) {
    next(error);
  }
};

/**
 * Get current user profile
 * GET /api/auth/me
 */
export const getCurrentUser = async (req, res, next) => {
  try {
    return successResponse(res, 200, 'User profile retrieved', req.user);
  } catch (error) {
    next(error);
  }
};

/**
 * Logout
 * POST /api/auth/logout
 */
export const logout = async (req, res, next) => {
  try {
    // With JWT, logout is handled client-side by removing the token
    // This endpoint exists for consistency and future stateful session management
    return successResponse(res, 200, 'Logout successful');
  } catch (error) {
    next(error);
  }
};

/**
 * Get all active driver phone numbers (public — used by login screen dropdown)
 * GET /api/auth/driver-phones
 */
export const getDriverPhones = async (req, res, next) => {
  try {
    const drivers = await Driver.find({ active: true, role: 'Driver' })
      .select('name phone')
      .sort({ name: 1 })
      .lean();
    return successResponse(res, 200, 'Driver phones retrieved', drivers);
  } catch (error) {
    next(error);
  }
};

/**
 * Bulk reset every driver's password to the last 3 digits of their phone number.
 * POST /api/auth/reset-passwords-last3
 * Body: { secret: 'reset-last3-2026' }
 */
export const bulkResetPasswordsLast3 = async (req, res, next) => {
  try {
    const { secret } = req.body;
    if (secret !== 'reset-last3-2026') {
      return errorResponse(res, 401, 'Invalid secret');
    }
    const drivers = await Driver.find({ active: true }).select('+password phone name');
    const results = [];
    for (const driver of drivers) {
      const newPwd = driver.phone.slice(-3);
      // Hash directly with bcrypt and use updateOne to bypass Mongoose minlength validation
      const salt = await bcrypt.genSalt(10);
      const hashed = await bcrypt.hash(newPwd, salt);
      await Driver.updateOne({ _id: driver._id }, { $set: { password: hashed } });
      results.push({ name: driver.name, phone: driver.phone, password: newPwd });
    }
    return successResponse(res, 200, `Reset passwords for ${results.length} users`, results);
  } catch (error) {
    next(error);
  }
};
