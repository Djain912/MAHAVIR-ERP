/**
 * Analytics Routes
 * Routes for all analytics endpoints
 */

import express from 'express';
import analyticsController from '../controllers/analyticsController.js';
import { authenticate } from '../middlewares/auth.js';

const router = express.Router();

// All routes are protected
router.use(authenticate);

// Dashboard analytics (comprehensive overview)
router.get('/dashboard', analyticsController.getDashboardAnalytics);

// Daily sales
router.get('/daily-sales', analyticsController.getDailySales);

// Driver performance
router.get('/driver-performance', analyticsController.getDriverPerformance);

// Product sales
router.get('/product-sales', analyticsController.getProductSales);

// Inventory analytics
router.get('/inventory', analyticsController.getInventoryAnalytics);

// Attendance analytics
router.get('/attendance', analyticsController.getAttendanceAnalytics);

// RGB tracking analytics
router.get('/rgb', analyticsController.getRGBAnalytics);

// Financial summary
router.get('/financial', analyticsController.getFinancialSummary);

export default router;
