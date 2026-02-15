/**
 * Purchase Bill Routes
 * Routes for bill-wise stock management
 */

import express from 'express';
import * as purchaseBillController from '../controllers/purchaseBillController.js';
import { authenticate, authorize } from '../middlewares/auth.js';

const router = express.Router();

// Protect all routes
router.use(authenticate);

/**
 * @route   GET /api/purchase-bills/stats
 * @desc    Get bill statistics
 * @access  Private (Admin, Supervisor)
 */
router.get('/stats', authorize('Admin', 'Supervisor'), purchaseBillController.getBillStats);

/**
 * @route   GET /api/purchase-bills/summary/by-product
 * @desc    Get purchase summary grouped by product
 * @access  Private (Admin, Supervisor)
 */
router.get('/summary/by-product', authorize('Admin', 'Supervisor'), purchaseBillController.getPurchaseSummaryByProduct);

/**
 * @route   POST /api/purchase-bills/return-standalone
 * @desc    Return any product (standalone, not tied to a bill item)
 * @access  Private (Admin, Supervisor)
 */
router.post('/return-standalone', authorize('Admin', 'Supervisor'), purchaseBillController.returnProductStandalone);

/**
 * @route   POST /api/purchase-bills
 * @desc    Create a new purchase bill with multiple products
 * @access  Private (Admin, Supervisor)
 */
router.post('/', authorize('Admin', 'Supervisor'), purchaseBillController.createPurchaseBill);

/**
 * @route   GET /api/purchase-bills
 * @desc    Get all purchase bills with filters
 * @access  Private (Admin, Supervisor)
 */
router.get('/', authorize('Admin', 'Supervisor'), purchaseBillController.getAllPurchaseBills);

/**
 * @route   GET /api/purchase-bills/:id
 * @desc    Get purchase bill by ID
 * @access  Private (Admin, Supervisor)
 */
router.get('/:id', authorize('Admin', 'Supervisor'), purchaseBillController.getPurchaseBillById);

/**
 * @route   POST /api/purchase-bills/:id/return/:itemIndex
 * @desc    Return pieces from a specific item in a bill
 * @access  Private (Admin, Supervisor)
 */
router.post('/:id/return/:itemIndex', authorize('Admin', 'Supervisor'), purchaseBillController.returnPiecesFromBill);

/**
 * @route   POST /api/purchase-bills/:id/return-product
 * @desc    Return any product within an existing bill (even if not in original bill)
 * @access  Private (Admin, Supervisor)
 */
router.post('/:id/return-product', authorize('Admin', 'Supervisor'), purchaseBillController.returnAnyProductInBill);

/**
 * @route   DELETE /api/purchase-bills/:id
 * @desc    Delete a purchase bill (only if no returns made)
 * @access  Private (Admin)
 */
router.delete('/:id', authorize('Admin'), purchaseBillController.deletePurchaseBill);

export default router;
