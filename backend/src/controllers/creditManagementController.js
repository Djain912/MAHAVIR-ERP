/**
 * Credit Management Controller
 * Handle HTTP requests for credit management
 */

import * as creditService from '../services/creditManagementService.js';

/**
 * Add credit transaction
 * POST /api/credit-management/transaction
 */
export const addCreditTransaction = async (req, res) => {
  try {
    const { partyType, partyId, ...transactionData } = req.body;
    const userId = req.user?._id;
    
    if (!partyType || !partyId) {
      return res.status(400).json({ error: 'partyType and partyId are required' });
    }
    
    const record = await creditService.addCreditTransaction(
      partyType,
      partyId,
      transactionData,
      userId
    );
    
    res.status(201).json(record);
  } catch (error) {
    console.error('Error adding credit transaction:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Get all credit records with filters
 * GET /api/credit-management
 */
export const getAllCreditRecords = async (req, res) => {
  try {
    const filters = req.query;
    const result = await creditService.getAllCreditRecords(filters);
    res.json({
      success: true,
      data: result.creditRecords,
      pagination: result.pagination
    });
  } catch (error) {
    console.error('Error getting credit records:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * Get credit record by ID
 * GET /api/credit-management/:id
 */
export const getCreditRecordById = async (req, res) => {
  try {
    const record = await creditService.getCreditRecordById(req.params.id);
    
    if (!record) {
      return res.status(404).json({ error: 'Credit record not found' });
    }
    
    res.json(record);
  } catch (error) {
    console.error('Error getting credit record:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Get or create credit record for a party
 * POST /api/credit-management/get-or-create
 */
export const getOrCreateCreditRecord = async (req, res) => {
  try {
    const { partyType, partyId } = req.body;
    
    if (!partyType || !partyId) {
      return res.status(400).json({ error: 'partyType and partyId are required' });
    }
    
    const record = await creditService.getOrCreateCreditRecord(partyType, partyId);
    res.json(record);
  } catch (error) {
    console.error('Error getting/creating credit record:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Update credit limit
 * PUT /api/credit-management/:id/credit-limit
 */
export const updateCreditLimit = async (req, res) => {
  try {
    const { creditLimit } = req.body;
    const userId = req.user?._id;
    
    if (creditLimit === undefined || creditLimit < 0) {
      return res.status(400).json({ error: 'Valid creditLimit is required' });
    }
    
    const record = await creditService.updateCreditLimit(
      req.params.id,
      creditLimit,
      userId
    );
    
    res.json(record);
  } catch (error) {
    console.error('Error updating credit limit:', error);
    res.status(400).json({ error: error.message });
  }
};

/**
 * Get credit summary
 * GET /api/credit-management/summary
 */
export const getCreditSummary = async (req, res) => {
  try {
    const filters = {
      partyType: req.query.partyType,
      creditStatus: req.query.creditStatus
    };
    
    const summary = await creditService.getCreditSummary(filters);
    res.json({
      success: true,
      data: {
        totalOutstanding: summary.totalOutstanding || 0,
        activeAccounts: summary.active?.count || 0,
        overdueAccounts: summary.overdue?.count || 0,
        blockedAccounts: summary.blocked?.count || 0,
        totalCreditGiven: summary.totalCreditGiven || 0,
        totalPaymentReceived: summary.totalPaymentReceived || 0
      }
    });
  } catch (error) {
    console.error('Error getting credit summary:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * Get top debtors
 * GET /api/credit-management/top-debtors
 */
export const getTopDebtors = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const debtors = await creditService.getTopDebtors(limit);
    res.json(debtors);
  } catch (error) {
    console.error('Error getting top debtors:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Sync all parties to credit management
 * POST /api/credit-management/sync
 */
export const syncAllParties = async (req, res) => {
  try {
    const result = await creditService.syncAllParties();
    res.json({
      success: true,
      message: result.message,
      data: {
        created: result.created,
        skipped: result.skipped,
        total: result.total
      }
    });
  } catch (error) {
    console.error('Error syncing parties:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

export default {
  addCreditTransaction,
  getAllCreditRecords,
  getCreditRecordById,
  getOrCreateCreditRecord,
  updateCreditLimit,
  getCreditSummary,
  getTopDebtors,
  syncAllParties
};
