/**
 * Settlement Controller
 * Handles settlement lock/unlock and related operations
 */

import * as settlementService from '../services/settlementService.js';

/**
 * POST /api/collections/:id/lock-settlement
 * Lock settlement (Accountant only)
 */
export const lockSettlement = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const userId = req.user?.id || req.user?._id;
    
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized - User ID not found'
      });
    }
    
    // Check if user has accountant role (implement role check as needed)
    // For now, allowing any authenticated user
    
    const collection = await settlementService.lockSettlement(
      id,
      userId,
      reason
    );
    
    res.status(200).json({
      success: true,
      message: 'Settlement locked successfully',
      data: collection
    });
  } catch (error) {
    console.error('Error in lockSettlement:', error);
    res.status(400).json({
      success: false,
      message: error.message || 'Failed to lock settlement',
      error: error.message
    });
  }
};

/**
 * POST /api/collections/:id/unlock-settlement
 * Unlock settlement (Admin only)
 */
export const unlockSettlement = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const userId = req.user?.id || req.user?._id;
    
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized - User ID not found'
      });
    }
    
    // Check if user has admin role
    const userRole = req.user?.role?.toLowerCase();
    if (userRole !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden - Only admins can unlock settlements'
      });
    }
    
    const collection = await settlementService.unlockSettlement(
      id,
      userId,
      reason
    );
    
    res.status(200).json({
      success: true,
      message: 'Settlement unlocked successfully',
      data: collection
    });
  } catch (error) {
    console.error('Error in unlockSettlement:', error);
    res.status(400).json({
      success: false,
      message: error.message || 'Failed to unlock settlement',
      error: error.message
    });
  }
};

/**
 * GET /api/collections/:id/settlement-status
 * Get settlement lock status
 */
export const getSettlementStatus = async (req, res) => {
  try {
    const { id } = req.params;
    
    const status = await settlementService.getSettlementStatus(id);
    
    res.status(200).json({
      success: true,
      data: status
    });
  } catch (error) {
    console.error('Error in getSettlementStatus:', error);
    res.status(404).json({
      success: false,
      message: error.message || 'Failed to fetch settlement status',
      error: error.message
    });
  }
};

/**
 * POST /api/collections/:id/calculate-settlement
 * Calculate and save settlement totals
 */
export const calculateSettlement = async (req, res) => {
  try {
    const { id } = req.params;
    
    const collection = await settlementService.calculateAndSaveSettlement(id);
    
    res.status(200).json({
      success: true,
      message: 'Settlement calculations updated successfully',
      data: collection
    });
  } catch (error) {
    console.error('Error in calculateSettlement:', error);
    res.status(400).json({
      success: false,
      message: error.message || 'Failed to calculate settlement',
      error: error.message
    });
  }
};

/**
 * GET /api/collections/locked-settlements
 * Get all locked settlements
 */
export const getLockedSettlements = async (req, res) => {
  try {
    const { startDate, endDate, driverId, limit } = req.query;
    
    const filters = {
      startDate,
      endDate,
      driverId,
      limit: parseInt(limit) || 50
    };
    
    const settlements = await settlementService.getLockedSettlements(filters);
    
    res.status(200).json({
      success: true,
      data: settlements,
      count: settlements.length
    });
  } catch (error) {
    console.error('Error in getLockedSettlements:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch locked settlements',
      error: error.message
    });
  }
};

/**
 * PUT /api/collections/:id/accountant-edit
 * Accountant edits before locking
 */
export const accountantEdit = async (req, res) => {
  try {
    const { id } = req.params;
    const editData = req.body;
    const userId = req.user?.id || req.user?._id;
    
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized - User ID not found'
      });
    }
    
    const collection = await settlementService.accountantEdit(
      id,
      editData,
      userId
    );
    
    res.status(200).json({
      success: true,
      message: 'Accountant edits saved successfully',
      data: collection
    });
  } catch (error) {
    console.error('Error in accountantEdit:', error);
    res.status(400).json({
      success: false,
      message: error.message || 'Failed to save accountant edits',
      error: error.message
    });
  }
};

/**
 * GET /api/collections/:id/settlement-history
 * Get settlement audit trail
 */
export const getSettlementHistory = async (req, res) => {
  try {
    const { id } = req.params;
    
    const history = await settlementService.getSettlementHistory(id);
    
    res.status(200).json({
      success: true,
      data: history,
      count: history.length
    });
  } catch (error) {
    console.error('Error in getSettlementHistory:', error);
    res.status(404).json({
      success: false,
      message: error.message || 'Failed to fetch settlement history',
      error: error.message
    });
  }
};

export default {
  lockSettlement,
  unlockSettlement,
  getSettlementStatus,
  calculateSettlement,
  getLockedSettlements,
  accountantEdit,
  getSettlementHistory
};
