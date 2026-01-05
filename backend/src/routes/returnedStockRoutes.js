/**
 * Returned Stock Routes
 * API routes for returned stock and RGB tracking management
 */

import express from 'express';
import * as returnedStockController from '../controllers/returnedStockController.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticate);

// Get pending approvals (Admin/Supervisor only)
router.get(
  '/pending-approvals',
  authorize('Admin', 'Supervisor'),
  returnedStockController.getPendingApprovals
);

// Prepare returned stock after PDF extraction (Admin/Supervisor only)
router.post(
  '/prepare/:pickListId',
  authorize('Admin', 'Supervisor'),
  returnedStockController.prepareReturnedStock
);

// Approve returned stock (Admin only)
router.post(
  '/approve/:pickListId',
  authorize('Admin'),
  returnedStockController.approveReturnedStock
);

// Reject returned stock (Admin only)
router.post(
  '/reject/:pickListId',
  authorize('Admin'),
  returnedStockController.rejectReturnedStock
);

// RGB Tracking Routes

// Get RGB stats (day-wise and cumulative) for all drivers or specific driver
router.get(
  '/rgb/stats',
  authorize('Admin', 'Supervisor'),
  returnedStockController.getRGBStats
);

// Get RGB stats for a specific driver
router.get(
  '/rgb/stats/:driverId',
  authorize('Admin', 'Supervisor', 'Driver'),
  returnedStockController.getDriverRGBStats
);

// Prepare RGB tracking after PDF extraction (Admin/Supervisor only)
router.post(
  '/rgb/prepare/:pickListId',
  authorize('Admin', 'Supervisor'),
  returnedStockController.prepareRGBTracking
);

// Approve RGB stock (Admin only)
router.post(
  '/rgb/approve/:rgbTrackingId',
  authorize('Admin'),
  returnedStockController.approveRGBStock
);

// Reject RGB stock (Admin only)
router.post(
  '/rgb/reject/:rgbTrackingId',
  authorize('Admin'),
  returnedStockController.rejectRGBStock
);

export default router;
