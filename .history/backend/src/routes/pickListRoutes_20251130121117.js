/**
 * PickList Routes
 * API endpoints for picklist operations
 */

import express from 'express';
import * as pickListController from '../controllers/pickListController.js';
import { authenticate } from '../middlewares/auth.js';
import { authorize } from '../middlewares/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Upload picklist PDF - Admin and Supervisor only
router.post(
  '/upload',
  authorize('Admin', 'Supervisor'),
  pickListController.upload.single('pdf'),
  pickListController.uploadPickList
);

// Get all picklists - All authenticated users
router.get('/', pickListController.getAllPickLists);

// Get picklist statistics
router.get('/stats', pickListController.getPickListStats);

// Get picklist by ID
router.get('/:id', pickListController.getPickListById);

// Download picklist PDF
router.get('/:id/download', pickListController.downloadPickList);

// Re-extract picklist data from PDF - Admin and Supervisor only
router.post('/:id/re-extract', authorize('Admin', 'Supervisor'), pickListController.reExtractPickList);

// Confirm picklist and deduct stock - Admin and Supervisor only
router.post('/:id/confirm', authorize('Admin', 'Supervisor'), pickListController.confirmPickList);

// Get RGB reconciliation data - All authenticated users
router.get('/:id/rgb-reconciliation', pickListController.getRGBReconciliation);

// Update picklist - Admin and Supervisor only
router.put('/:id', authorize('Admin', 'Supervisor'), pickListController.updatePickList);

// Delete picklist - Admin only
router.delete('/:id', authorize('Admin'), pickListController.deletePickList);

export default router;
