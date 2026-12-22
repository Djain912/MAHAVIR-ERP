import express from 'express';
import { requireActionPassword } from '../middlewares/actionPassword.js';
import * as cashCollectionController from '../controllers/cashCollectionController.js';
import * as bifurcationDraftController from '../controllers/bifurcationDraftController.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Submit cash collection (Driver can submit their own, Admin/Supervisor can submit for any driver)
router.post('/', 
  authorize('Admin', 'Supervisor', 'Driver'),
  cashCollectionController.submitCashCollection
);

// Get all cash collections (Drivers see only their own, Admin/Supervisor see all)
router.get('/',
  authorize('Admin', 'Supervisor', 'Driver'),
  cashCollectionController.getAllCashCollections
);

// Get driver cash statistics
router.get('/stats/:driverId?',
  authorize('Admin', 'Supervisor', 'Driver'),
  cashCollectionController.getDriverCashStats
);

// Get driver credit report (variance & credits)
router.get('/credit-report/:driverId?',
  authorize('Admin', 'Supervisor', 'Driver'),
  cashCollectionController.getDriverCreditReport
);

// Get invoice-wise credit report for driver (Excel-like format)
router.get('/invoice-credits/:driverId?',
  authorize('Admin', 'Supervisor', 'Driver'),
  cashCollectionController.getDriverInvoiceCreditReport
);

// Get all credit collections (admin dashboard)
router.get('/credit-collections',
  authorize('Admin', 'Supervisor'),
  cashCollectionController.getCreditCollections
);

// Get all cash allocations (Cash Collections dashboard)
router.get('/cash-allocations',
  authorize('Admin', 'Supervisor'),
  cashCollectionController.getCashAllocations
);

// Create a manual cash entry (admin counter cash)
router.post('/manual-cash-entry',
  authorize('Admin', 'Supervisor'),
  cashCollectionController.createManualCashEntry
);

// Update a manual cash entry (admin counter cash)
router.put('/manual-cash-entry/:id',
  authorize('Admin', 'Supervisor'),
  requireActionPassword, cashCollectionController.updateManualCashEntry
);

// Delete a manual cash entry (admin counter cash)
router.delete('/manual-cash-entry/:id',
  authorize('Admin', 'Supervisor'),
  requireActionPassword, cashCollectionController.deleteManualCashEntry
);

// Update a credit payment cash entry (from invoice report payment)
router.put('/credit-payment-entry/:collectionId/:paymentId',
  authorize('Admin', 'Supervisor'),
  requireActionPassword, cashCollectionController.updateCreditPaymentEntry
);

// Delete a credit payment cash entry (from invoice report payment)
router.delete('/credit-payment-entry/:collectionId/:paymentId',
  authorize('Admin', 'Supervisor'),
  requireActionPassword, cashCollectionController.deleteCreditPaymentEntry
);

// Denomination adjustment (swap notes, same total)
router.post('/denomination-adjustment',
  authorize('Admin', 'Supervisor'),
  cashCollectionController.saveDenominationAdjustment
);

// Get denomination adjustment history
router.get('/denomination-adjustment',
  authorize('Admin', 'Supervisor'),
  cashCollectionController.getDenominationAdjustments
);

// Get driver-wise RGB statistics (Admin dashboard RGB tab + Driver app stats)
router.get('/rgb-stats/driver-wise',
  authorize('Admin', 'Supervisor', 'Driver'),
  cashCollectionController.getDriverWiseRGBStats
);

// Get driver monthly stats (per-day RGB + Cash short/more for all drivers)
router.get('/rgb-stats/monthly',
  authorize('Admin', 'Supervisor'),
  cashCollectionController.getDriverMonthlyStats
);

// Get driver's available credit for non-premium store allocations
router.get('/available-credit/:driverId',
  authorize('Admin', 'Supervisor'),
  cashCollectionController.getDriverAvailableCredit
);

router.get('/shop-search',
  authorize('Admin', 'Supervisor'),
  cashCollectionController.getSettlementShops
);

// Get cash collection by ID
router.get('/:id',
  authorize('Admin', 'Supervisor', 'Driver'),
  cashCollectionController.getCashCollectionById
);

// Update cash collection (only before verification)
router.put('/:id',
  authorize('Admin', 'Supervisor', 'Driver'),
  cashCollectionController.updateCashCollection
);

// Verify cash collection (Admin/Supervisor only)
router.patch('/:id/verify',
  authorize('Admin', 'Supervisor'),
  cashCollectionController.verifyCashCollection
);

// Reconcile cash collection (Admin only)
router.patch('/:id/reconcile',
  authorize('Admin'),
  cashCollectionController.reconcileCashCollection
);

// ===== Bifurcation Draft (auto-save/restore before final submit) =====
router.post('/:id/draft',
  authorize('Admin', 'Supervisor'),
  bifurcationDraftController.saveDraft
);

router.get('/:id/draft',
  authorize('Admin', 'Supervisor'),
  bifurcationDraftController.getDraft
);

router.delete('/:id/draft',
  authorize('Admin', 'Supervisor'),
  bifurcationDraftController.deleteDraft
);

// Update collection details (cheque, credit, bounce) - Admin only
router.patch('/:id/details',
  authorize('Admin', 'Supervisor'),
  cashCollectionController.updateCollectionDetails
);

// Unlock a fully-segregated collection for editing (Admin only)
router.patch('/:id/unlock',
  authorize('Admin'),
  cashCollectionController.unlockCollection
);

// Surgically update a single allocation entry and propagate changes (Admin only)
router.patch('/:id/surgical-update',
  authorize('Admin'),
  cashCollectionController.surgicalUpdateAllocation
);

// Cancel bill (Admin/Supervisor/Driver can cancel)
router.patch('/:id/cancel',
  authorize('Admin', 'Supervisor', 'Driver'),
  cashCollectionController.cancelBill
);

// Get cancelled bills
router.get('/cancelled/list',
  authorize('Admin', 'Supervisor', 'Driver'),
  cashCollectionController.getCancelledBills
);

// Delete cash collection (Admin only, only before verification)
router.delete('/:id',
  authorize('Admin'),
  cashCollectionController.deleteCashCollection
);

// Allocate bill cancellation for counter sales (Admin/Supervisor only)
router.post('/:id/allocate-bill-cancellation',
  authorize('Admin', 'Supervisor'),
  cashCollectionController.allocateBillCancellation
);

export default router;
