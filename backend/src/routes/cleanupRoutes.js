/**
 * Cleanup Routes
 * Placeholder router for cleanup-related endpoints.
 * This route exists so the backend can start while cleanup APIs are not yet implemented.
 */

import express from 'express';

const router = express.Router();

router.get('/', (req, res) => {
  res.json({ 
    success: true, 
    message: 'Cleanup route is available',
    buildTime: '2026-06-20T11:27:00 IST',
    hasSalaryFix: true
  });
});

export default router;

