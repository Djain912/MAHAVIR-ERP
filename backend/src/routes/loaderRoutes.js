/**
 * Loader Routes
 */

import express from 'express';
import * as loaderController from '../controllers/loaderController.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { validate, validateObjectId } from '../middlewares/validation.js';
import { loaderValidation } from '../utils/validation.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Get all loaders
router.get('/', loaderController.getAllLoaders);

// Get single loader
router.get('/:id', loaderController.getLoaderById);

// Create loader
router.post('/', loaderController.createLoader);

// Update loader
router.put('/:id', loaderController.updateLoader);

// A salary change must have an effective month so payroll history stays intact.
router.put('/:id/salary-rates', authorize('Admin'), validateObjectId(), validate(loaderValidation.updateSalaryRates), loaderController.updateLoaderSalaryRates);

// Delete loader (soft delete)
router.delete('/:id', loaderController.deleteLoader);

export default router;
