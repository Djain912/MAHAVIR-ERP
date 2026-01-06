/**
 * Driver Performance Routes
 * API endpoints for driver performance reports
 */

import express from 'express';
import { getDriverPerformanceReport, getAllDrivers, getAllManagers, getPicklistDetails } from '../services/driverPerformanceService.js';

const router = express.Router();

/**
 * @route   GET /api/driver-performance/report
 * @desc    Get driver performance report with filters
 * @access  Private
 */
router.get('/report', async (req, res) => {
  try {
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      driverId: req.query.driverId,
      managerId: req.query.managerId
    };

    console.log('[GET /driver-performance/report] Filters:', filters);
    const result = await getDriverPerformanceReport(filters);
    
    res.json(result);
  } catch (error) {
    console.error('Error fetching driver performance report:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/driver-performance/picklist/:id
 * @desc    Get picklist details with items grouped by category
 * @access  Private
 */
router.get('/picklist/:id', async (req, res) => {
  try {
    console.log('[GET /driver-performance/picklist] ID:', req.params.id);
    const result = await getPicklistDetails(req.params.id);
    res.json(result);
  } catch (error) {
    console.error('Error fetching picklist details:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/driver-performance/drivers
 * @desc    Get all active drivers for filter dropdown
 * @access  Private
 */
router.get('/drivers', async (req, res) => {
  try {
    const result = await getAllDrivers();
    res.json(result);
  } catch (error) {
    console.error('Error fetching drivers:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * @route   GET /api/driver-performance/managers
 * @desc    Get all managers/wholesalers for filter dropdown
 * @access  Private
 */
router.get('/managers', async (req, res) => {
  try {
    const result = await getAllManagers();
    res.json(result);
  } catch (error) {
    console.error('Error fetching managers:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

export default router;
