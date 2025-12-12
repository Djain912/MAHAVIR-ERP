/**
 * Bottle Tracking Controller
 * Handles driver bottle returns and variance tracking
 */

import {
  updateBottleReturns,
  getDriverBottleHistory,
  getDriverBottleVariance
} from '../services/bottleTrackingService.js';
import Driver from '../models/Driver.js';

/**
 * Submit bottle returns for a picklist
 * POST /api/driver/bottle-return/:picklistId
 */
export const submitBottleReturn = async (req, res) => {
  try {
    const { picklistId } = req.params;
    const { actualReturns, notes } = req.body;

    // Validate input
    if (typeof actualReturns !== 'number' || actualReturns < 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid actualReturns value. Must be a positive number.'
      });
    }

    const result = await updateBottleReturns(picklistId, actualReturns, notes);

    res.status(200).json({
      success: true,
      message: result.message,
      data: {
        pickListNumber: result.picklist.pickListNumber,
        rgbBottleTracking: result.picklist.rgbBottleTracking,
        driverName: result.driver?.name,
        bottleVariance: result.bottleVariance,
        shortBottles: result.shortBottles
      }
    });

  } catch (error) {
    console.error('❌ Error submitting bottle return:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to submit bottle return'
    });
  }
};

/**
 * Get driver's bottle variance history
 * GET /api/driver/:driverId/bottle-history
 */
export const getBottleHistory = async (req, res) => {
  try {
    const { driverId } = req.params;
    const limit = parseInt(req.query.limit) || 30;

    const history = await getDriverBottleHistory(driverId, limit);

    res.status(200).json({
      success: true,
      data: history
    });

  } catch (error) {
    console.error('❌ Error fetching bottle history:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch bottle history'
    });
  }
};

/**
 * Get current bottle variance for driver
 * GET /api/driver/:driverId/bottle-variance
 */
export const getBottleVariance = async (req, res) => {
  try {
    const { driverId } = req.params;

    const variance = await getDriverBottleVariance(driverId);

    res.status(200).json({
      success: true,
      data: variance
    });

  } catch (error) {
    console.error('❌ Error fetching bottle variance:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch bottle variance'
    });
  }
};

/**
 * Get bottle variance by driver phone (for driver app login)
 * GET /api/driver/bottle-variance-by-phone/:phone
 */
export const getBottleVarianceByPhone = async (req, res) => {
  try {
    const { phone } = req.params;

    const driver = await Driver.findOne({ phone });
    if (!driver) {
      return res.status(404).json({
        success: false,
        message: 'Driver not found'
      });
    }

    const variance = await getDriverBottleVariance(driver._id);

    res.status(200).json({
      success: true,
      data: variance
    });

  } catch (error) {
    console.error('❌ Error fetching bottle variance by phone:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch bottle variance'
    });
  }
};

export default {
  submitBottleReturn,
  getBottleHistory,
  getBottleVariance,
  getBottleVarianceByPhone
};
