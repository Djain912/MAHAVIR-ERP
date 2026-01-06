/**
 * Cash Management Routes
 */

import express from 'express';
import * as cashController from '../controllers/cashManagementController.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Summary routes (must be before :id routes)
router.get('/summary', authorize(['Admin', 'Supervisor']), cashController.getCashSummary);
router.get('/driver-summary', authorize(['Admin', 'Supervisor']), cashController.getDriverWiseSummary);
router.get('/denomination-breakdown', authorize(['Admin', 'Supervisor']), cashController.getNetDenominationBreakdown);

// Bulk operations
router.put('/bulk-status', authorize(['Admin', 'Supervisor']), cashController.bulkUpdateReconciliation);
router.put('/mark-deposited', authorize(['Admin', 'Supervisor']), cashController.markAsDeposited);

// CRUD operations
router.post('/', authorize(['Admin', 'Supervisor', 'Driver']), cashController.createCashEntry);
router.get('/', authorize(['Admin', 'Supervisor', 'Driver']), cashController.getAllCashEntries);
router.get('/:id', authorize(['Admin', 'Supervisor', 'Driver']), cashController.getCashEntryById);
router.put('/:id', authorize(['Admin', 'Supervisor']), cashController.updateCashEntry);
router.put('/:id/status', authorize(['Admin', 'Supervisor']), cashController.updateReconciliationStatus);
router.delete('/:id', authorize(['Admin']), cashController.deleteCashEntry);

export default router;
