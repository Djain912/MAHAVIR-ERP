/**
 * Day-Wise Summary Routes
 * API endpoints for day-wise breakdowns and summaries
 */

import express from 'express';
import * as dayWiseController from '../controllers/dayWiseController.js';
import { authenticate } from '../middlewares/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// GET /api/day-wise/cash-summary
router.get('/cash-summary', dayWiseController.getDayWiseCashSummary);

// GET /api/day-wise/cheque-summary
router.get('/cheque-summary', dayWiseController.getDayWiseChequeSummary);

// GET /api/day-wise/credit-summary
router.get('/credit-summary', dayWiseController.getDayWiseCreditSummary);

// GET /api/day-wise/overall-pending
router.get('/overall-pending', dayWiseController.getOverallPendingSummary);

// GET /api/day-wise/collection/:id/details
router.get('/collection/:id/details', dayWiseController.getCollectionDayWiseDetails);

export default router;
