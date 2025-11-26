/**
 * Cash Management Service
 * Business logic for cash collection tracking and reconciliation
 */

import CashManagement from '../models/CashManagement.js';
import mongoose from 'mongoose';

/**
 * Create cash management entry
 */
export const createCashEntry = async (cashData) => {
  try {
    // Calculate variance if expected amount is provided
    if (cashData.expectedAmount) {
      cashData.variance = cashData.amount - cashData.expectedAmount;
    }
    
    const cashEntry = await CashManagement.create(cashData);
    console.log(`✅ Created cash entry: ₹${cashEntry.amount} from ${cashEntry.source}`);
    return cashEntry;
  } catch (error) {
    console.error('Error creating cash entry:', error);
    throw error;
  }
};

/**
 * Get all cash entries with filters
 */
export const getAllCashEntries = async (filters = {}) => {
  const query = {};
  
  // Date range filter
  if (filters.startDate || filters.endDate) {
    query.collectionDate = {};
    if (filters.startDate) query.collectionDate.$gte = new Date(filters.startDate);
    if (filters.endDate) query.collectionDate.$lte = new Date(filters.endDate);
  }
  
  // Status filter
  if (filters.reconciliationStatus) {
    query.reconciliationStatus = filters.reconciliationStatus;
  }
  
  // Driver filter
  if (filters.driverId) {
    query.driverId = filters.driverId;
  }
  
  // Retailer filter
  if (filters.retailerId) {
    query.retailerId = filters.retailerId;
  }
  
  // Source filter
  if (filters.source) {
    query.source = filters.source;
  }
  
  // Bank deposit filter
  if (filters.depositedToBank !== undefined) {
    query.depositedToBank = filters.depositedToBank === 'true';
  }
  
  const page = parseInt(filters.page) || 1;
  const limit = parseInt(filters.limit) || 50;
  const skip = (page - 1) * limit;
  
  const [entries, total] = await Promise.all([
    CashManagement.find(query)
      .populate('retailerId', 'name code contactNumber')
      .populate('driverId', 'name')
      .populate('collectionId')
      .sort({ collectionDate: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    CashManagement.countDocuments(query)
  ]);
  
  return {
    cashEntries: entries,
    pagination: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit)
    }
  };
};

/**
 * Get cash entry by ID
 */
export const getCashEntryById = async (entryId) => {
  return await CashManagement.findById(entryId)
    .populate('retailerId')
    .populate('driverId')
    .populate('collectionId');
};

/**
 * Update cash entry
 */
export const updateCashEntry = async (entryId, updateData) => {
  const entry = await CashManagement.findByIdAndUpdate(
    entryId,
    { $set: updateData },
    { new: true, runValidators: true }
  );
  
  if (!entry) {
    throw new Error('Cash entry not found');
  }
  
  return entry;
};

/**
 * Update reconciliation status
 */
export const updateReconciliationStatus = async (entryId, status, userId, remarks = '') => {
  const entry = await CashManagement.findById(entryId);
  
  if (!entry) {
    throw new Error('Cash entry not found');
  }
  
  entry.reconciliationStatus = status;
  entry.remarks = remarks;
  entry.modifiedBy = userId;
  
  if (status === 'Verified') {
    entry.verifiedBy = userId;
    entry.verifiedAt = new Date();
  } else if (status === 'Reconciled') {
    entry.reconciledBy = userId;
    entry.reconciledAt = new Date();
  }
  
  await entry.save();
  return entry;
};

/**
 * Bulk update reconciliation status
 */
export const bulkUpdateReconciliation = async (entryIds, status, userId, remarks = '') => {
  const results = {
    success: 0,
    failed: 0,
    errors: []
  };
  
  for (const entryId of entryIds) {
    try {
      await updateReconciliationStatus(entryId, status, userId, remarks);
      results.success++;
    } catch (error) {
      results.failed++;
      results.errors.push({
        entryId,
        error: error.message
      });
    }
  }
  
  return results;
};

/**
 * Mark cash as deposited to bank
 */
export const markAsDeposited = async (entryIds, depositData, userId) => {
  const { depositDate, bankName, depositSlipNumber } = depositData;
  
  const result = await CashManagement.updateMany(
    { _id: { $in: entryIds } },
    {
      $set: {
        depositedToBank: true,
        depositDate: new Date(depositDate),
        bankName,
        depositSlipNumber,
        modifiedBy: userId
      }
    }
  );
  
  return result;
};

/**
 * Get cash summary
 */
export const getCashSummary = async (startDate, endDate) => {
  const summary = await CashManagement.getSummary(startDate, endDate);
  
  const totals = {
    totalEntries: 0,
    totalAmount: 0,
    totalVariance: 0,
    pending: { count: 0, amount: 0 },
    verified: { count: 0, amount: 0 },
    reconciled: { count: 0, amount: 0 },
    discrepancy: { count: 0, amount: 0 }
  };
  
  summary.forEach(item => {
    totals.totalEntries += item.count;
    totals.totalAmount += item.totalAmount;
    totals.totalVariance += item.totalVariance;
    
    const status = item._id.toLowerCase();
    if (totals[status]) {
      totals[status].count = item.count;
      totals[status].amount = item.totalAmount;
    }
  });
  
  return totals;
};

/**
 * Get driver-wise summary
 */
export const getDriverWiseSummary = async (startDate, endDate) => {
  return await CashManagement.getDriverWiseSummary(startDate, endDate);
};

/**
 * Delete cash entry
 */
export const deleteCashEntry = async (entryId) => {
  const entry = await CashManagement.findByIdAndDelete(entryId);
  
  if (!entry) {
    throw new Error('Cash entry not found');
  }
  
  return { message: 'Cash entry deleted successfully' };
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
  deleteCashEntry
};
