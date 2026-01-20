/**
 * Driver Load Routes
 * API endpoints for managing driver loads
 */

import express from 'express';
import {
  getDriversForAssignment,
  assignDriverToPicklist,
  addManualProducts,
  addManualProductsSimple,
  removeManualProduct,
  assignCounterSalesToDriver,
  addCounterSales,
  removeCounterSaleFromLoad,
  getDriverLoadById,
  getAllDriverLoads,
  getDriverLoads,
  getDriverCurrentLoad,
  getDriverTodayLoads,
  startDriverLoad,
  getUnassignedCounterSales,
  getAvailableCounterSales,
  getPartiesForAssignment,
  getProductsForSelection,
  createDriverLoad,
  finalizeDriverLoad,
  getDriverLoadStats,
  completeDriverLoad,
  cancelDriverLoad,
  deleteDriverLoad,
  createLoadWithCounterSales,
  createLoadWithManualProducts,
  cleanupAbandonedDrafts
} from '../controllers/driverLoadController.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = express.Router();

// Get drivers for dropdown
router.get('/drivers', authenticate, getDriversForAssignment);

// Get parties (retailers/wholesalers) for assignment
router.get('/parties', authenticate, getPartiesForAssignment);

// Get products for manual product selection
router.get('/products', authenticate, getProductsForSelection);

// Get driver load stats
router.get('/stats', authenticate, authorize('Admin', 'Supervisor'), getDriverLoadStats);

// Get unassigned counter sale orders
router.get('/unassigned-counter-sales', authenticate, authorize('Admin', 'Supervisor'), getUnassignedCounterSales);

// Get available counter sale orders (approved, not assigned)
router.get('/available-counter-sales', authenticate, authorize('Admin', 'Supervisor'), getAvailableCounterSales);

// Get all driver loads (legacy)
router.get('/all', authenticate, authorize('Admin', 'Supervisor'), getAllDriverLoads);

// Get driver loads with filters (for management page)
router.get('/', authenticate, authorize('Admin', 'Supervisor'), getDriverLoads);

// Get driver's loads for TODAY (for driver app - based on scheduledDate)
router.get('/driver/:driverId/today', authenticate, getDriverTodayLoads);

// Get driver's current load (for driver app - legacy)
router.get('/driver/:driverId/current', authenticate, getDriverCurrentLoad);

// Get driver load by ID
router.get('/:id', authenticate, getDriverLoadById);

// Create new driver load (without picklist)
router.post('/', authenticate, authorize('Admin', 'Supervisor'), createDriverLoad);

// Assign driver to picklist
router.post('/assign-picklist/:picklistId', authenticate, authorize('Admin', 'Supervisor'), assignDriverToPicklist);

// Add manual products to load (with product lookup)
router.post('/:loadId/manual-products', authenticate, authorize('Admin', 'Supervisor'), addManualProductsSimple);

// Remove manual product from load
router.delete('/:loadId/manual-products/:productIndex', authenticate, authorize('Admin', 'Supervisor'), removeManualProduct);

// Assign counter sales to load
router.post('/:loadId/counter-sales', authenticate, authorize('Admin', 'Supervisor'), addCounterSales);

// Remove counter sale from load
router.delete('/:loadId/counter-sales/:orderId', authenticate, authorize('Admin', 'Supervisor'), removeCounterSaleFromLoad);

// Finalize driver load (commits all changes - stock deduction, assignments)
router.post('/:loadId/finalize', authenticate, authorize('Admin', 'Supervisor'), finalizeDriverLoad);

// Cancel draft driver load (delete without committing)
router.delete('/:loadId/cancel', authenticate, authorize('Admin', 'Supervisor'), cancelDriverLoad);

// Delete driver load with full rollback (works for both draft and finalized)
router.delete('/:loadId/delete', authenticate, authorize('Admin', 'Supervisor'), deleteDriverLoad);

// Cleanup abandoned draft loads (older than 24 hours)
router.post('/cleanup/abandoned-drafts', authenticate, authorize('Admin', 'Supervisor'), cleanupAbandonedDrafts);

// Create load with counter sales only (independent assignment)
router.post('/assign-counter-sales', authenticate, authorize('Admin', 'Supervisor'), createLoadWithCounterSales);

// Create load with manual products only (independent assignment)
router.post('/assign-manual-products', authenticate, authorize('Admin', 'Supervisor'), createLoadWithManualProducts);

// Complete driver load
router.post('/:loadId/complete', authenticate, authorize('Admin', 'Supervisor'), completeDriverLoad);

// Start delivery (driver action)
router.post('/:loadId/start', authenticate, startDriverLoad);

export default router;
