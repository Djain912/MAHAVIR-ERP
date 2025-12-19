/**
 * Settlement Routes
 * API endpoints for settlement lock/unlock and operations
 */

import express from 'express';
import * as settlementController from '../controllers/settlementController.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// POST /api/settlement/:id/lock
// Lock settlement (Accountant/Admin)
router.post('/:id/lock', settlementController.lockSettlement);

// POST /api/settlement/:id/unlock
// Unlock settlement (Admin only)
router.post('/:id/unlock', authorize('Admin'), settlementController.unlockSettlement);

// GET /api/settlement/:id/status
// Get settlement lock status
router.get('/:id/status', settlementController.getSettlementStatus);

// POST /api/settlement/:id/calculate
// Calculate and save settlement totals
router.post('/:id/calculate', settlementController.calculateSettlement);

// GET /api/settlement/locked
// Get all locked settlements
router.get('/locked', settlementController.getLockedSettlements);

// PUT /api/settlement/:id/accountant-edit
// Accountant edits before locking
router.put('/:id/accountant-edit', settlementController.accountantEdit);

// GET /api/settlement/:id/history
// Get settlement audit trail
router.get('/:id/history', settlementController.getSettlementHistory);

export default router;
