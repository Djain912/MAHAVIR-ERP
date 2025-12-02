/**
 * Driver Load Routes
 * API endpoints for managing driver loads
 */

import express from 'express';
import {
  getDriversForAssignment,
  assignDriverToPicklist,
  addManualProducts,
  removeManualProduct,
  assignCounterSalesToDriver,
  removeCounterSaleFromLoad,
  getDriverLoadById,
  getAllDriverLoads,
  getDriverCurrentLoad,
  startDriverLoad,
  getUnassignedCounterSales,
  getPartiesForAssignment,
  createDriverLoad,
  finalizeDriverLoad
} from '../controllers/driverLoadController.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = express.Router();

// Get drivers for dropdown
router.get('/drivers', authenticate, getDriversForAssignment);

// Get parties (retailers/wholesalers) for assignment
router.get('/parties', authenticate, getPartiesForAssignment);

// Get unassigned counter sale orders
router.get('/unassigned-counter-sales', authenticate, authorize('Admin', 'Supervisor'), getUnassignedCounterSales);

// Get all driver loads
router.get('/', authenticate, authorize('Admin', 'Supervisor'), getAllDriverLoads);

// Get driver's current load (for driver app)
router.get('/driver/:driverId/current', authenticate, getDriverCurrentLoad);

// Get driver load by ID
router.get('/:id', authenticate, getDriverLoadById);

// Create new driver load (without picklist)
router.post('/', authenticate, authorize('Admin', 'Supervisor'), createDriverLoad);

// Assign driver to picklist
router.post('/assign-picklist/:picklistId', authenticate, authorize('Admin', 'Supervisor'), assignDriverToPicklist);

// Add manual products to load
router.post('/:loadId/manual-products', authenticate, authorize('Admin', 'Supervisor'), addManualProducts);

// Remove manual product from load
router.delete('/:loadId/manual-products/:productIndex', authenticate, authorize('Admin', 'Supervisor'), removeManualProduct);

// Assign counter sales to load
router.post('/:loadId/counter-sales', authenticate, authorize('Admin', 'Supervisor'), assignCounterSalesToDriver);

// Remove counter sale from load
router.delete('/:loadId/counter-sales/:orderId', authenticate, authorize('Admin', 'Supervisor'), removeCounterSaleFromLoad);

// Finalize driver load
router.post('/:loadId/finalize', authenticate, authorize('Admin', 'Supervisor'), finalizeDriverLoad);

// Start delivery (driver action)
router.post('/:loadId/start', authenticate, startDriverLoad);

export default router;
