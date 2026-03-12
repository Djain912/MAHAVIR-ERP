/**
 * PickList Extracted Routes v2.0
 * API endpoints for extracted pick list operations
 * Updated: Added approval workflow endpoints
 */

import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { authenticate } from '../middlewares/auth.js';
import * as pickListExtractedController from '../controllers/pickListExtractedController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Ensure upload directory exists (absolute path so it works regardless of CWD)
const uploadDir = path.join(__dirname, '..', '..', 'uploads', 'picklists');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure multer for PDF uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'picklist-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'));
    }
  },
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

// All routes require authentication
router.use(authenticate);

/**
 * @route   POST /api/picklists-extracted/upload
 * @desc    Upload and extract pick list from PDF (no auto stock reduction)
 * @access  Private
 */
router.post('/upload', upload.single('pdf'), pickListExtractedController.extractAndSavePickList);

/**
 * @route   GET /api/picklists-extracted
 * @desc    Get all extracted pick lists
 * @access  Private
 */
router.get('/', pickListExtractedController.getAllPickLists);

/**
 * @route   GET /api/picklists-extracted/pending
 * @desc    Get pick lists pending approval
 * @access  Private
 */
router.get('/pending', pickListExtractedController.getPendingPickLists);

/**
 * @route   GET /api/picklists-extracted/rgb-items
 * @desc    Get RGB items from approved pick lists for reconciliation
 * @access  Private
 */
router.get('/rgb-items', pickListExtractedController.getRGBItemsForReconciliation);

/**
 * @route   GET /api/picklists-extracted/stats/summary
 * @desc    Get pick list statistics
 * @access  Private
 */
router.get('/stats/summary', pickListExtractedController.getPickListStats);

/**
 * @route   GET /api/picklists-extracted/rgb-tracking
 * @desc    Get RGB tracking records
 * @access  Private
 */
router.get('/rgb-tracking', pickListExtractedController.getRGBTracking);

/**
 * @route   GET /api/picklists-extracted/rgb-tracking/stats/summary
 * @desc    Get RGB statistics
 * @access  Private
 */
router.get('/rgb-tracking/stats/summary', pickListExtractedController.getRGBStats);

/**
 * @route   GET /api/picklists-extracted/rgb-tracking/:id
 * @desc    Get RGB tracking by ID
 * @access  Private
 */
router.get('/rgb-tracking/:id', pickListExtractedController.getRGBTrackingByIdHandler);

/**
 * @route   POST /api/picklists-extracted/rgb-tracking/:id/verify
 * @desc    Verify RGB returns
 * @access  Private
 */
router.post('/rgb-tracking/:id/verify', pickListExtractedController.verifyRGBReturnsHandler);

/**
 * @route   POST /api/picklists-extracted/rgb-tracking/:id/settle
 * @desc    Settle RGB returns
 * @access  Private
 */
router.post('/rgb-tracking/:id/settle', pickListExtractedController.settleRGBReturnsHandler);

/**
 * @route   GET /api/picklists-extracted/number/:pickListNumber
 * @desc    Get pick list by pick list number
 * @access  Private
 */
router.get('/number/:pickListNumber', pickListExtractedController.getPickListByNumber);

/**
 * @route   GET /api/picklists-extracted/:id/validate-stock
 * @desc    Validate stock availability before approval (does NOT reduce stock)
 * @access  Private (Admin)
 */
router.get('/:id/validate-stock', pickListExtractedController.validateStockForPickList);

/**
 * @route   POST /api/picklists-extracted/:id/approve
 * @desc    Approve pick list and reduce stock (by sell qty) - BLOCKS if insufficient stock
 * @access  Private (Admin)
 */
router.post('/:id/approve', pickListExtractedController.approvePickList);

/**
 * @route   POST /api/picklists-extracted/:id/quick-assign
 * @desc    FAST: Approve AND assign driver in ONE call (saves 1-2 seconds)
 * @access  Private (Admin)
 */
router.post('/:id/quick-assign', pickListExtractedController.quickApproveAndAssign);

/**
 * @route   POST /api/picklists-extracted/:id/reject
 * @desc    Reject pick list
 * @access  Private (Admin)
 */
router.post('/:id/reject', pickListExtractedController.rejectPickList);

/**
 * @route   POST /api/picklists-extracted/:id/re-extract
 * @desc    Re-extract data from PDF (updates expectedCollection, totalCollected)
 * @access  Private (Admin)
 */
router.post('/:id/re-extract', pickListExtractedController.reExtractPickList);

/**
 * @route   GET /api/picklists-extracted/:id
 * @desc    Get pick list by ID
 * @access  Private
 */
router.get('/:id', pickListExtractedController.getPickListById);

/**
 * @route   PUT /api/picklists-extracted/:id
 * @desc    Update pick list
 * @access  Private
 */
router.put('/:id', pickListExtractedController.updatePickList);

/**
 * @route   DELETE /api/picklists-extracted/:id
 * @desc    Delete pick list
 * @access  Private
 */
router.delete('/:id', pickListExtractedController.deletePickList);

/**
 * @route   POST /api/picklists-extracted/:id/reduce-stock
 * @desc    Manually reduce stock for pick list
 * @access  Private
 */
router.post('/:id/reduce-stock', pickListExtractedController.manualReduceStock);

/**
 * @route   POST /api/picklists-extracted/:id/reverse-stock
 * @desc    Reverse stock reduction
 * @access  Private
 */
router.post('/:id/reverse-stock', pickListExtractedController.reverseStock);

/**
 * @route   POST /api/picklists-extracted/:id/rgb-returns
 * @desc    Process RGB (Returnable Glass Bottles) returns
 * @access  Private
 */
router.post('/:id/rgb-returns', pickListExtractedController.processRGBReturnsHandler);

/**
 * @route   POST /api/picklists-extracted/:id/reconcile
 * @desc    Reconcile pick list with cash collection
 * @access  Private
 */
router.post('/:id/reconcile', pickListExtractedController.reconcilePickListHandler);

/**
 * @route   GET /api/picklists-extracted/reconciliation/reports
 * @desc    Get reconciliation reports
 * @access  Private
 */
router.get('/reconciliation/reports', pickListExtractedController.getReconciliationReportsHandler);

/**
 * @route   GET /api/picklists-extracted/reconciliation/stats
 * @desc    Get reconciliation statistics
 * @access  Private
 */
router.get('/reconciliation/stats', pickListExtractedController.getReconciliationStatsHandler);

/**
 * @route   GET /api/picklists-extracted/:id/variance-breakdown
 * @desc    Get variance breakdown for pick list
 * @access  Private
 */
router.get('/:id/variance-breakdown', pickListExtractedController.getVarianceBreakdownHandler);

export default router;
