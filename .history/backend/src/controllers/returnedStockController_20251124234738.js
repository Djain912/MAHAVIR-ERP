/**
 * Returned Stock Controller
 * Handles HTTP requests for returned stock and RGB tracking with admin approval
 */

import * as returnedStockService from '../services/returnedStockService.js';

/**
 * Get pending approvals for returned stock and RGB
 * GET /api/returned-stock/pending-approvals
 */
export const getPendingApprovals = async (req, res, next) => {
  try {
    const { date, driverId } = req.query;
    
    const pendingApprovals = await returnedStockService.getPendingApprovals({
      date,
      driverId
    });
    
    res.status(200).json({
      success: true,
      data: pendingApprovals
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Approve returned stock and add to inventory
 * POST /api/returned-stock/approve/:pickListId
 */
export const approveReturnedStock = async (req, res, next) => {
  try {
    const { pickListId } = req.params;
    const userId = req.user._id;
    
    const result = await returnedStockService.approveAndAddReturnedStock(pickListId, userId);
    
    res.status(200).json({
      success: true,
      message: 'Returned stock approved and added to inventory',
      data: result
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Reject returned stock
 * POST /api/returned-stock/reject/:pickListId
 */
export const rejectReturnedStock = async (req, res, next) => {
  try {
    const { pickListId } = req.params;
    const { reason } = req.body;
    const userId = req.user._id;
    
    if (!reason) {
      return res.status(400).json({
        success: false,
        message: 'Rejection reason is required'
      });
    }
    
    const result = await returnedStockService.rejectReturnedStock(pickListId, userId, reason);
    
    res.status(200).json({
      success: true,
      message: 'Returned stock rejected',
      data: result
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Approve RGB stock and add to inventory
 * POST /api/returned-stock/rgb/approve/:rgbTrackingId
 */
export const approveRGBStock = async (req, res, next) => {
  try {
    const { rgbTrackingId } = req.params;
    const userId = req.user._id;
    
    const result = await returnedStockService.approveAndAddRGBStock(rgbTrackingId, userId);
    
    res.status(200).json({
      success: true,
      message: 'RGB stock approved and added to inventory',
      data: result
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Reject RGB stock
 * POST /api/returned-stock/rgb/reject/:rgbTrackingId
 */
export const rejectRGBStock = async (req, res, next) => {
  try {
    const { rgbTrackingId } = req.params;
    const { reason } = req.body;
    const userId = req.user._id;
    
    if (!reason) {
      return res.status(400).json({
        success: false,
        message: 'Rejection reason is required'
      });
    }
    
    const result = await returnedStockService.rejectRGBStock(rgbTrackingId, userId, reason);
    
    res.status(200).json({
      success: true,
      message: 'RGB stock rejected',
      data: result
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Prepare returned stock from pick list (called after PDF extraction)
 * POST /api/returned-stock/prepare/:pickListId
 */
export const prepareReturnedStock = async (req, res, next) => {
  try {
    const { pickListId } = req.params;
    
    const result = await returnedStockService.prepareReturnedStock(pickListId);
    
    res.status(200).json({
      success: true,
      message: 'Returned stock calculated and prepared for approval',
      data: result
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Prepare RGB tracking from pick list
 * POST /api/returned-stock/rgb/prepare/:pickListId
 */
export const prepareRGBTracking = async (req, res, next) => {
  try {
    const { pickListId } = req.params;
    const { driverId } = req.body;
    
    if (!driverId) {
      return res.status(400).json({
        success: false,
        message: 'Driver ID is required'
      });
    }
    
    const result = await returnedStockService.prepareRGBTracking(pickListId, driverId);
    
    res.status(200).json({
      success: true,
      message: 'RGB tracking prepared for approval',
      data: result
    });
  } catch (error) {
    next(error);
  }
};
