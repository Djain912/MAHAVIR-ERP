/**
 * Retailer Credit Ledger Routes
 */

import express from 'express';
import * as creditLedgerController from '../controllers/creditLedgerController.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Get all retailers with outstanding credits
router.get('/outstanding',
  authorize('Admin', 'Supervisor'),
  creditLedgerController.getAllOutstandingCredits
);

// Get credit ledger summary
router.get('/summary',
  authorize('Admin', 'Supervisor'),
  creditLedgerController.getCreditLedgerSummary
);

// Get credit history for a specific retailer
router.get('/retailer/:retailerId',
  authorize('Admin', 'Supervisor'),
  creditLedgerController.getRetailerCreditHistory
);

// Get outstanding balance for a specific retailer
router.get('/retailer/:retailerId/balance',
  authorize('Admin', 'Supervisor'),
  creditLedgerController.getRetailerOutstandingBalance
);

// Create manual adjustment (Admin only)
router.post('/adjust',
  authorize('Admin'),
  creditLedgerController.createManualAdjustment
);

export default router;
