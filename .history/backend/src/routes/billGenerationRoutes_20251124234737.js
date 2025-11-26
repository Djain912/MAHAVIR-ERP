/**
 * Bill Generation Routes
 * API endpoints for bill generation
 */

import express from 'express';
import { authenticate } from '../middlewares/auth.js';
import * as billGenerationController from '../controllers/billGenerationController.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

/**
 * @route   GET /api/bills/wholesalers
 * @desc    Get all wholesalers with dispatch summary
 * @access  Private
 */
router.get('/wholesalers', billGenerationController.getWholesalersWithSummary);

/**
 * @route   GET /api/bills/wholesaler/:wholesalerId
 * @desc    Get bill data for a specific wholesaler
 * @access  Private
 */
router.get('/wholesaler/:wholesalerId', billGenerationController.getWholesalerBillData);

/**
 * @route   POST /api/bills/generate-pdf
 * @desc    Generate PDF bill for a wholesaler
 * @access  Private
 */
router.post('/generate-pdf', billGenerationController.generatePDFBill);

export default router;
