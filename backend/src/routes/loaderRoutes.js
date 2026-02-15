/**
 * Loader Routes
 */

import express from 'express';
import * as loaderController from '../controllers/loaderController.js';
import { authenticate } from '../middlewares/auth.js';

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

// Delete loader (soft delete)
router.delete('/:id', loaderController.deleteLoader);

export default router;
