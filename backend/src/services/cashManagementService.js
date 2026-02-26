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
    .populate('collectionId')
    .lean();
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
 * Get cash summary with collections and expenses separated
 */
export const getCashSummary = async (startDate, endDate) => {
  // Get separate summaries for collections and expenses
  const [collectionsSummary, expensesSummary] = await Promise.all([
    CashManagement.aggregate([
      {
        $match: {
          collectionDate: {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
          },
          transactionType: { $ne: 'Expense' } // Collections only
        }
      },
      {
        $group: {
          _id: '$reconciliationStatus',
          count: { $sum: 1 },
          totalAmount: { $sum: '$amount' },
          totalVariance: { $sum: '$variance' }
        }
      }
    ]),
    CashManagement.aggregate([
      {
        $match: {
          collectionDate: {
            $gte: new Date(startDate),
            $lte: new Date(endDate)
          },
          transactionType: 'Expense' // Expenses only
        }
      },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          totalAmount: { $sum: '$amount' }
        }
      }
    ])
  ]);
  
  const totals = {
    totalEntries: 0,
    totalAmount: 0,
    totalVariance: 0,
    pending: { count: 0, amount: 0 },
    verified: { count: 0, amount: 0 },
    reconciled: { count: 0, amount: 0 },
    discrepancy: { count: 0, amount: 0 },
    // Add expense tracking
    totalExpenses: 0,
    totalExpenseAmount: 0,
    netCashAvailable: 0
  };
  
  collectionsSummary.forEach(item => {
    totals.totalEntries += item.count;
    totals.totalAmount += item.totalAmount;
    totals.totalVariance += item.totalVariance;
    
    const status = item._id.toLowerCase();
    if (totals[status]) {
      totals[status].count = item.count;
      totals[status].amount = item.totalAmount;
    }
  });
  
  // Add expense data
  if (expensesSummary.length > 0) {
    totals.totalExpenses = expensesSummary[0].count;
    totals.totalExpenseAmount = expensesSummary[0].totalAmount;
  }
  
  // Calculate net cash available
  totals.netCashAvailable = totals.totalAmount - totals.totalExpenseAmount;
  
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

/**
 * Get net denomination breakdown (collections - expenses)
 */
export const getNetDenominationBreakdown = async (startDate, endDate) => {
  const dateFilter = {
    collectionDate: {
      $gte: new Date(startDate),
      $lte: new Date(endDate)
    }
  };
  
  // Get all cash entries with denominations
  const entries = await CashManagement.find(dateFilter).select('transactionType denominations coins').lean();
  
  // Aggregate denominations
  const denominationTotals = {};
  let totalCoinsCollected = 0;
  let totalCoinsExpensed = 0;
  
  for (const entry of entries) {
    const isExpense = entry.transactionType === 'Expense';
    
    if (entry.denominations && entry.denominations.length > 0) {
      for (const denom of entry.denominations) {
        const noteValue = denom.note;
        const count = denom.count || 0;
        
        if (!denominationTotals[noteValue]) {
          denominationTotals[noteValue] = { 
            noteValue, 
            collected: 0, 
            expensed: 0, 
            net: 0,
            collectedAmount: 0,
            expensedAmount: 0,
            netAmount: 0
          };
        }
        
        if (isExpense) {
          denominationTotals[noteValue].expensed += count;
          denominationTotals[noteValue].expensedAmount += noteValue * count;
        } else {
          denominationTotals[noteValue].collected += count;
          denominationTotals[noteValue].collectedAmount += noteValue * count;
        }
        
        denominationTotals[noteValue].net = denominationTotals[noteValue].collected - denominationTotals[noteValue].expensed;
        denominationTotals[noteValue].netAmount = denominationTotals[noteValue].collectedAmount - denominationTotals[noteValue].expensedAmount;
      }
    }
    
    if (entry.coins) {
      if (isExpense) {
        totalCoinsExpensed += entry.coins;
      } else {
        totalCoinsCollected += entry.coins;
      }
    }
  }
  
  // Convert to sorted array (highest denomination first)
  const denominationBreakdown = Object.values(denominationTotals)
    .sort((a, b) => b.noteValue - a.noteValue);
  
  return {
    denominations: denominationBreakdown,
    coins: {
      collected: totalCoinsCollected,
      expensed: totalCoinsExpensed,
      net: totalCoinsCollected - totalCoinsExpensed
    },
    summary: {
      totalCollected: denominationBreakdown.reduce((sum, d) => sum + d.collectedAmount, 0) + totalCoinsCollected,
      totalExpensed: denominationBreakdown.reduce((sum, d) => sum + d.expensedAmount, 0) + totalCoinsExpensed,
      netAvailable: denominationBreakdown.reduce((sum, d) => sum + d.netAmount, 0) + (totalCoinsCollected - totalCoinsExpensed)
    }
  };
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
