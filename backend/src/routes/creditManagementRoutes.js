/**
 * Credit Management Routes
 */

import express from 'express';
import * as creditController from '../controllers/creditManagementController.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Summary and reports (must be before :id routes)
router.get('/summary', authorize('Admin', 'Supervisor'), creditController.getCreditSummary);
router.get('/top-debtors', authorize('Admin', 'Supervisor'), creditController.getTopDebtors);
router.get('/party-comparison', authorize('Admin', 'Supervisor'), creditController.getPartyComparison);

// Sync operation
router.post('/sync', authorize('Admin'), creditController.syncAllParties);
router.post('/merge-parties', authorize('Admin', 'Supervisor'), creditController.mergeParties);

// Transaction management
router.post('/transaction', authorize('Admin', 'Supervisor', 'Driver'), creditController.addCreditTransaction);
router.post('/get-or-create', authorize('Admin', 'Supervisor', 'Driver'), creditController.getOrCreateCreditRecord);

// CRUD operations
router.get('/', authorize('Admin', 'Supervisor', 'Driver'), creditController.getAllCreditRecords);
router.get('/:id', authorize('Admin', 'Supervisor', 'Driver'), creditController.getCreditRecordById);
router.put('/:id/credit-limit', authorize('Admin', 'Supervisor'), creditController.updateCreditLimit);
router.patch('/:id/admin-update', authorize('Admin', 'Supervisor'), creditController.adminUpdateCreditRecord);

export default router;
