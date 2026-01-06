/**
 * Cash Management Controller
 * Handle HTTP requests for cash management
 */

import * as cashService from '../services/cashManagementService.js';

/**
 * Create new cash entry
 * POST /api/cash-management
 */
export const createCashEntry = async (req, res) => {
  try {
    const cashData = {
      ...req.body,
      createdBy: req.user?._id
    };
    
    const entry = await cashService.createCashEntry(cashData);
    res.status(201).json(entry);
  } catch (error) {
    console.error('Error creating cash entry:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Get all cash entries with filters
 * GET /api/cash-management
 */
export const getAllCashEntries = async (req, res) => {
  try {
    const filters = req.query;
    const result = await cashService.getAllCashEntries(filters);
    res.json(result);
  } catch (error) {
    console.error('Error getting cash entries:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get cash entry by ID
 * GET /api/cash-management/:id
 */
export const getCashEntryById = async (req, res) => {
  try {
    const entry = await cashService.getCashEntryById(req.params.id);
    
    if (!entry) {
      return res.status(404).json({ error: 'Cash entry not found' });
    }
    
    res.json(entry);
  } catch (error) {
    console.error('Error getting cash entry:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Update cash entry
 * PUT /api/cash-management/:id
 */
export const updateCashEntry = async (req, res) => {
  try {
    const updateData = {
      ...req.body,
      modifiedBy: req.user?._id
    };
    
    const entry = await cashService.updateCashEntry(req.params.id, updateData);
    res.json(entry);
  } catch (error) {
    console.error('Error updating cash entry:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Update reconciliation status
 * PUT /api/cash-management/:id/status
 */
export const updateReconciliationStatus = async (req, res) => {
  try {
    const { status, remarks } = req.body;
    const userId = req.user?._id;
    
    const entry = await cashService.updateReconciliationStatus(
      req.params.id,
      status,
      userId,
      remarks
    );
    
    res.json(entry);
  } catch (error) {
    console.error('Error updating reconciliation status:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Bulk update reconciliation status
 * PUT /api/cash-management/bulk-status
 */
export const bulkUpdateReconciliation = async (req, res) => {
  try {
    const { entryIds, status, remarks } = req.body;
    const userId = req.user?._id;
    
    if (!entryIds || !Array.isArray(entryIds) || entryIds.length === 0) {
      return res.status(400).json({ error: 'entryIds array is required' });
    }
    
    if (!status) {
      return res.status(400).json({ error: 'status is required' });
    }
    
    const results = await cashService.bulkUpdateReconciliation(
      entryIds,
      status,
      userId,
      remarks
    );
    
    res.json(results);
  } catch (error) {
    console.error('Error bulk updating reconciliation:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Mark cash as deposited to bank
 * PUT /api/cash-management/mark-deposited
 */
export const markAsDeposited = async (req, res) => {
  try {
    const { entryIds, depositDate, bankName, depositSlipNumber } = req.body;
    const userId = req.user?._id;
    
    if (!entryIds || !Array.isArray(entryIds) || entryIds.length === 0) {
      return res.status(400).json({ error: 'entryIds array is required' });
    }
    
    const result = await cashService.markAsDeposited(
      entryIds,
      { depositDate, bankName, depositSlipNumber },
      userId
    );
    
    res.json(result);
  } catch (error) {
    console.error('Error marking as deposited:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Get cash summary
 * GET /api/cash-management/summary
 */
export const getCashSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const summary = await cashService.getCashSummary(startDate, endDate);
    res.json(summary);
  } catch (error) {
    console.error('Error getting cash summary:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get driver-wise summary
 * GET /api/cash-management/driver-summary
 */
export const getDriverWiseSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const summary = await cashService.getDriverWiseSummary(startDate, endDate);
    res.json(summary);
  } catch (error) {
    console.error('Error getting driver summary:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Delete cash entry
 * DELETE /api/cash-management/:id
 */
export const deleteCashEntry = async (req, res) => {
  try {
    const result = await cashService.deleteCashEntry(req.params.id);
    res.json(result);
  } catch (error) {
    console.error('Error deleting cash entry:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Get net denomination breakdown (collections - expenses)
 * GET /api/cash-management/denomination-breakdown
 */
export const getNetDenominationBreakdown = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    // Default to today if no dates provided
    const start = startDate || new Date().toISOString().split('T')[0];
    const end = endDate || new Date().toISOString().split('T')[0];
    
    // Set proper date range
    const startDateTime = new Date(start);
    startDateTime.setHours(0, 0, 0, 0);
    
    const endDateTime = new Date(end);
    endDateTime.setHours(23, 59, 59, 999);
    
    const breakdown = await cashService.getNetDenominationBreakdown(startDateTime, endDateTime);
    res.json({
      success: true,
      data: breakdown,
      dateRange: { startDate: start, endDate: end }
    });
  } catch (error) {
    console.error('Error getting denomination breakdown:', error);
    res.status(500).json({ error: error.message });
  }
};

export default {
  createCashEntry,
  getAllCashEntries,
  getCashEntryById,
  updateCashEntry,
  updateReconciliationStatus,
  bulkUpdateReconciliation,
  markAsDeposited,
  getCashSummary,
  getDriverWiseSummary,
  deleteCashEntry,
  getNetDenominationBreakdown
};
