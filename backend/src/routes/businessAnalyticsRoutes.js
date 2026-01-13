/**
 * Business Analytics Routes
 * Comprehensive analytics API with export functionality
 */

import express from 'express';
import * as businessAnalyticsController from '../controllers/businessAnalyticsController.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Get comprehensive business analytics
// GET /api/business-analytics?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
router.get('/',
  authorize('Admin', 'Supervisor'),
  businessAnalyticsController.getBusinessAnalytics
);

// Get quick stats for dashboard
// GET /api/business-analytics/quick-stats
router.get('/quick-stats',
  authorize('Admin', 'Supervisor'),
  businessAnalyticsController.getQuickStats
);

// Export analytics data to Excel
// GET /api/business-analytics/export?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&reportType=collections|dispatches|counter-sales|expenses|cheques|credits
router.get('/export',
  authorize('Admin', 'Supervisor'),
  businessAnalyticsController.exportAnalytics
);

export default router;
