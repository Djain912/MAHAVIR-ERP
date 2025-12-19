/**
 * Day-Wise Summary Controller
 * Handles API requests for day-wise breakdowns and summaries
 */

import * as dayWiseService from '../services/dayWiseSummaryService.js';

/**
 * GET /api/collections/day-wise-summary
 * Get day-wise cash collection summary
 */
export const getDayWiseCashSummary = async (req, res) => {
  try {
    const { startDate, endDate, driverId } = req.query;
    
    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: 'Start date and end date are required'
      });
    }
    
    const summary = await dayWiseService.getDayWiseCashSummary(
      startDate,
      endDate,
      driverId
    );
    
    res.status(200).json({
      success: true,
      data: summary,
      count: summary.length
    });
  } catch (error) {
    console.error('Error in getDayWiseCashSummary:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch day-wise cash summary',
      error: error.message
    });
  }
};

/**
 * GET /api/cheques/day-wise-summary
 * Get day-wise cheque summary
 */
export const getDayWiseChequeSummary = async (req, res) => {
  try {
    const { startDate, endDate, status } = req.query;
    
    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: 'Start date and end date are required'
      });
    }
    
    const summary = await dayWiseService.getDayWiseChequeSummary(
      startDate,
      endDate,
      status
    );
    
    res.status(200).json({
      success: true,
      data: summary,
      count: summary.length
    });
  } catch (error) {
    console.error('Error in getDayWiseChequeSummary:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch day-wise cheque summary',
      error: error.message
    });
  }
};

/**
 * GET /api/credits/day-wise-summary
 * Get day-wise credit summary
 */
export const getDayWiseCreditSummary = async (req, res) => {
  try {
    const { startDate, endDate, partyType } = req.query;
    
    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: 'Start date and end date are required'
      });
    }
    
    const summary = await dayWiseService.getDayWiseCreditSummary(
      startDate,
      endDate,
      partyType
    );
    
    res.status(200).json({
      success: true,
      data: summary,
      count: summary.length
    });
  } catch (error) {
    console.error('Error in getDayWiseCreditSummary:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch day-wise credit summary',
      error: error.message
    });
  }
};

/**
 * GET /api/collections/overall-pending
 * Get overall pending amounts summary
 */
export const getOverallPendingSummary = async (req, res) => {
  try {
    const summary = await dayWiseService.getOverallPendingSummary();
    
    res.status(200).json({
      success: true,
      data: summary
    });
  } catch (error) {
    console.error('Error in getOverallPendingSummary:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch overall pending summary',
      error: error.message
    });
  }
};

/**
 * GET /api/collections/:id/day-wise-details
 * Get detailed day-wise breakdown for specific collection
 */
export const getCollectionDayWiseDetails = async (req, res) => {
  try {
    const { id } = req.params;
    
    const details = await dayWiseService.getCollectionDayWiseDetails(id);
    
    res.status(200).json({
      success: true,
      data: details
    });
  } catch (error) {
    console.error('Error in getCollectionDayWiseDetails:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch collection details',
      error: error.message
    });
  }
};

export default {
  getDayWiseCashSummary,
  getDayWiseChequeSummary,
  getDayWiseCreditSummary,
  getOverallPendingSummary,
  getCollectionDayWiseDetails
};
