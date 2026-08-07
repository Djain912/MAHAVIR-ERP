import express from 'express';
import { authenticate, authorize } from '../middlewares/auth.js';
import { getOverview, getSection } from '../controllers/executiveAnalyticsController.js';

const router = express.Router();

router.use(authenticate);
router.use(authorize('Admin', 'Supervisor'));

router.get('/overview', getOverview);
router.get('/:section', getSection);

export default router;
