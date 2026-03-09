/**
 * Expense Controller
 * Handle daily expense operations
 */

import Expense from '../models/Expense.js';
import CashManagement from '../models/CashManagement.js';
import CashCollection from '../models/CashCollection.js';
import { successResponse, errorResponse } from '../utils/response.js';

/**
 * Create new expense
 * POST /api/expenses
 */
export const createExpense = async (req, res) => {
  try {
    const expenseData = {
      ...req.body,
      createdBy: req.user.id
    };
    
    const expense = await Expense.create(expenseData);
    
    // If payment mode is Cash, create CashManagement entry for deduction
    if (expense.paymentMode === 'Cash' && expense.amount > 0) {
      try {
        // Convert expense denominations to CashManagement format
        const denominationsArray = [];
        if (expense.denominations) {
          const denomMap = {
            note2000: 2000,
            note500: 500,
            note200: 200,
            note100: 100,
            note50: 50,
            note20: 20,
            note10: 10
          };
          
          for (const [key, count] of Object.entries(expense.denominations.toObject ? expense.denominations.toObject() : expense.denominations)) {
            if (count > 0 && denomMap[key]) {
              denominationsArray.push({
                note: denomMap[key],
                count: count,
                amount: denomMap[key] * count
              });
            }
          }
        }
        
        // Calculate coins total - support both new coins field and old individual fields
        let coinsTotal = 0;
        if (expense.denominations) {
          const denomObj = expense.denominations.toObject ? expense.denominations.toObject() : expense.denominations;
          if (denomObj.coins !== undefined && denomObj.coins > 0) {
            // New format: coins is already the total amount
            coinsTotal = parseFloat(denomObj.coins) || 0;
          } else {
            // Old format fallback: calculate from individual coin fields
            const coinMap = { coin10: 10, coin5: 5, coin2: 2, coin1: 1 };
            for (const [key, count] of Object.entries(denomObj)) {
              if (count > 0 && coinMap[key]) {
                coinsTotal += coinMap[key] * count;
              }
            }
          }
        }
        
        await CashManagement.create({
          expenseId: expense._id,
          transactionType: 'Expense',
          amount: expense.amount,
          collectionDate: expense.date,
          source: 'Expense Deduction',
          reconciliationStatus: 'Verified', // Expenses are auto-verified
          denominations: denominationsArray,
          coins: coinsTotal,
          remarks: `${expense.category}: ${expense.description}`,
          createdBy: req.user.id
        });
        
        console.log(`💸 Created cash deduction entry for expense: ₹${expense.amount} (${expense.category})`);
      } catch (cashError) {
        console.error('Error creating cash deduction entry:', cashError);
        // Don't fail expense creation if cash entry fails
      }
    }
    
    const populatedExpense = await Expense.findById(expense._id)
      .populate('createdBy', 'name role')
      .populate('approvedBy', 'name role');
    
    return successResponse(res, 201, 'Expense created successfully', populatedExpense);
  } catch (error) {
    console.error('Error creating expense:', error);
    return errorResponse(res, 400, error.message);
  }
};

/**
 * Get all expenses with filters
 * GET /api/expenses?startDate=&endDate=&category=&status=
 */
export const getAllExpenses = async (req, res) => {
  try {
    const { startDate, endDate, category, status, createdBy, page = 1, limit = 50 } = req.query;
    
    const filter = {};
    
    // Default to last 30 days when no date filter provided (avoids full collection scan)
    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    } else {
      // No date range provided: default to last 90 days
      const defaultStart = new Date();
      defaultStart.setDate(defaultStart.getDate() - 90);
      filter.date = { $gte: defaultStart };
    }
    
    if (category) filter.category = category;
    if (status) filter.status = status;
    if (createdBy) filter.createdBy = createdBy;
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [expenses, total] = await Promise.all([
      Expense.find(filter)
        .populate('createdBy', 'name role')
        .populate('approvedBy', 'name role')
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      Expense.countDocuments(filter)
    ]);
    
    // Calculate summary
    const summary = {
      totalExpenses: total,
      totalAmount: expenses.reduce((sum, exp) => sum + exp.amount, 0),
      byCategory: {}
    };
    
    expenses.forEach(exp => {
      if (!summary.byCategory[exp.category]) {
        summary.byCategory[exp.category] = { count: 0, amount: 0 };
      }
      summary.byCategory[exp.category].count++;
      summary.byCategory[exp.category].amount += exp.amount;
    });
    
    return successResponse(res, 200, 'Expenses retrieved successfully', {
      expenses,
      summary,
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    console.error('Error fetching expenses:', error);
    return errorResponse(res, 500, error.message);
  }
};

/**
 * Get expense by ID
 * GET /api/expenses/:id
 */
export const getExpenseById = async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id)
      .populate('createdBy', 'name role')
      .populate('approvedBy', 'name role');
    
    if (!expense) {
      return errorResponse(res, 404, 'Expense not found');
    }
    
    return successResponse(res, 200, 'Expense retrieved successfully', expense);
  } catch (error) {
    console.error('Error fetching expense:', error);
    return errorResponse(res, 500, error.message);
  }
};

/**
 * Update expense
 * PUT /api/expenses/:id
 */
export const updateExpense = async (req, res) => {
  try {
    const expense = await Expense.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    ).populate('createdBy', 'name role')
     .populate('approvedBy', 'name role');
    
    if (!expense) {
      return errorResponse(res, 404, 'Expense not found');
    }
    
    return successResponse(res, 200, 'Expense updated successfully', expense);
  } catch (error) {
    console.error('Error updating expense:', error);
    return errorResponse(res, 400, error.message);
  }
};

/**
 * Delete expense
 * DELETE /api/expenses/:id
 */
export const deleteExpense = async (req, res) => {
  try {
    const expense = await Expense.findByIdAndDelete(req.params.id);
    
    if (!expense) {
      return errorResponse(res, 404, 'Expense not found');
    }
    
    // Also delete the corresponding CashManagement entry
    try {
      const deletedCashEntry = await CashManagement.findOneAndDelete({ expenseId: expense._id });
      if (deletedCashEntry) {
        console.log(`💸 Deleted cash deduction entry for expense: ₹${deletedCashEntry.amount}`);
      }
    } catch (cashError) {
      console.error('Error deleting cash entry:', cashError);
    }
    
    return successResponse(res, 200, 'Expense deleted successfully');
  } catch (error) {
    console.error('Error deleting expense:', error);
    return errorResponse(res, 500, error.message);
  }
};

/**
 * Get daily summary
 * GET /api/expenses/summary/daily?date=2025-10-25
 */
export const getDailySummary = async (req, res) => {
  try {
    const date = req.query.date || new Date();
    const { summary, total, cashExpenseCount, denominationsUsed } = await Expense.getDailySummary(date);
    
    return successResponse(res, 200, 'Daily summary retrieved successfully', {
      date,
      summary,
      total,
      cashExpenseCount,
      denominationsUsed
    });
  } catch (error) {
    console.error('Error fetching daily summary:', error);
    return errorResponse(res, 500, error.message);
  }
};

/**
 * Get monthly summary
 * GET /api/expenses/summary/monthly?month=10&year=2025
 */
export const getMonthlySummary = async (req, res) => {
  try {
    const month = parseInt(req.query.month);
    const year = parseInt(req.query.year);
    
    const summary = await Expense.getMonthlySummary(month, year);
    
    return successResponse(res, 200, 'Monthly summary retrieved successfully', {
      month,
      year,
      summary
    });
  } catch (error) {
    console.error('Error fetching monthly summary:', error);
    return errorResponse(res, 500, error.message);
  }
};

/**
 * Approve expense
 * PUT /api/expenses/:id/approve
 */
export const approveExpense = async (req, res) => {
  try {
    const expense = await Expense.findByIdAndUpdate(
      req.params.id,
      {
        status: 'Approved',
        approvedBy: req.user.id
      },
      { new: true }
    ).populate('createdBy', 'name role')
     .populate('approvedBy', 'name role');
    
    if (!expense) {
      return errorResponse(res, 404, 'Expense not found');
    }
    
    return successResponse(res, 200, 'Expense approved successfully', expense);
  } catch (error) {
    console.error('Error approving expense:', error);
    return errorResponse(res, 400, error.message);
  }
};

/**
 * Reject expense
 * PUT /api/expenses/:id/reject
 */
export const rejectExpense = async (req, res) => {
  try {
    const expense = await Expense.findByIdAndUpdate(
      req.params.id,
      {
        status: 'Rejected',
        approvedBy: req.user.id,
        remarks: req.body.remarks
      },
      { new: true }
    ).populate('createdBy', 'name role')
     .populate('approvedBy', 'name role');
    
    if (!expense) {
      return errorResponse(res, 404, 'Expense not found');
    }
    
    return successResponse(res, 200, 'Expense rejected successfully', expense);
  } catch (error) {
    console.error('Error rejecting expense:', error);
    return errorResponse(res, 400, error.message);
  }
};

/**
 * Get available denominations for expense
 * GET /api/expenses/available-denominations
 * Supports optional query params: ?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
 * - Without dates: ALL TIME (total collected - total used)
 * - With dates: Only collections & expenses within that date range
 */
export const getAvailableDenominations = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    // Build date filter if provided
    let collectionDateFilter = {};
    let expenseDateFilter = {};
    
    if (startDate || endDate) {
      collectionDateFilter.collectionDate = {};
      expenseDateFilter.date = {};
      
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        collectionDateFilter.collectionDate.$gte = start;
        expenseDateFilter.date.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        collectionDateFilter.collectionDate.$lte = end;
        expenseDateFilter.date.$lte = end;
      }
    }
    
    // Initialize denomination structure
    const collected = {
      note2000: 0, note500: 0, note200: 0, note100: 0,
      note50: 0, note20: 0, note10: 0
    };
    let totalCoinsCollected = 0;
    
    const used = {
      note2000: 0, note500: 0, note200: 0, note100: 0,
      note50: 0, note20: 0, note10: 0,
      coin10: 0, coin5: 0, coin2: 0, coin1: 0
    };
    
    // Get cash collections (filtered by date if provided)
    const collections = await CashCollection.find(collectionDateFilter).lean();
    
    console.log(`📊 Found ${collections.length} collections for denomination calculation${startDate || endDate ? ` (filtered: ${startDate || 'any'} to ${endDate || 'any'})` : ' (ALL TIME)'}`);
    
    
    // Map noteValue to denomination key
    const noteValueToKey = {
      2000: 'note2000',
      500: 'note500',
      200: 'note200',
      100: 'note100',
      50: 'note50',
      20: 'note20',
      10: 'note10'
    };
    
    // Helper to process denominations array
    const processDenominations = (denominations, coins) => {
      if (denominations && denominations.length > 0) {
        for (const d of denominations) {
          const key = noteValueToKey[d.noteValue];
          if (key && d.noteCount > 0) {
            collected[key] += d.noteCount;
          }
        }
      }
      if (coins && coins > 0) {
        totalCoinsCollected += coins;
      }
    };
    
    // Aggregate denominations from all collections (same logic as getCashAllocations)
    for (const collection of collections) {
      // Get root-level denominations as fallback
      const rootDenoms = collection.denominations || [];
      const rootCoins = collection.coins || 0;
      
      // ===== SOURCE 1: PICKLIST CASH =====
      const picklistDenoms = (collection.picklistCollection?.cashCollection?.denominations?.length > 0 
                            ? collection.picklistCollection.cashCollection.denominations 
                            : rootDenoms) || [];
      const picklistCoins = (collection.picklistCollection?.cashCollection?.coins !== undefined 
                            ? collection.picklistCollection.cashCollection.coins 
                            : rootCoins) || 0;
      const picklistCash = collection.picklistCollection?.cashCollection?.totalCash || 
                           collection.grandTotals?.totalCashCollected || 
                           collection.totalCashCollected || 0;
      
      if (picklistCash > 0) {
        processDenominations(picklistDenoms, picklistCoins);
      }
      
      // ===== SOURCE 2: MANUAL PRODUCTS CASH =====
      const manualCash = collection.manualProductsCollection?.cashCollection?.totalCash || 0;
      const manualDenoms = collection.manualProductsCollection?.cashCollection?.denominations || [];
      const manualCoins = collection.manualProductsCollection?.cashCollection?.coins || 0;
      
      if (manualCash > 0) {
        processDenominations(manualDenoms, manualCoins);
      }
      
      // ===== SOURCE 3: COUNTER SALE ORDERS CASH =====
      if (collection.counterSalesCollection?.orders && collection.counterSalesCollection.orders.length > 0) {
        for (const order of collection.counterSalesCollection.orders) {
          const orderCash = order.cashCollection?.totalCash || order.totalCollected || 0;
          if (orderCash > 0) {
            processDenominations(order.cashCollection?.denominations, order.cashCollection?.coins);
          }
        }
      }
      
      // ===== SOURCE 4: CREDIT PAYMENTS (from credit ledger) =====
      if (collection.creditPayments && collection.creditPayments.length > 0) {
        for (const payment of collection.creditPayments) {
          if (payment.denominations) {
            collected.note500 += payment.denominations.note500 || 0;
            collected.note200 += payment.denominations.note200 || 0;
            collected.note100 += payment.denominations.note100 || 0;
            collected.note50 += payment.denominations.note50 || 0;
            collected.note20 += payment.denominations.note20 || 0;
            collected.note10 += payment.denominations.note10 || 0;
          }
          if (payment.coins && payment.coins > 0) {
            totalCoinsCollected += payment.coins;
          }
        }
      }
    }
    
    // ===== ACTUAL CASH TOTAL (sum of real amount fields, not denomination counts) =====
    // Denomination-based total misses collections where denomination breakdown was not entered.
    // This loop mirrors getCashAllocations 5-source logic so the total matches Cash Collections page.
    let actualTotalCollected = 0;
    for (const col of collections) {
      // Source 1: Picklist cash
      const plCash = col.picklistCollection?.cashCollection?.totalCash ||
                     col.grandTotals?.totalCashCollected ||
                     col.totalCashCollected || 0;
      actualTotalCollected += plCash;

      // Source 2: Manual products cash
      actualTotalCollected += col.manualProductsCollection?.cashCollection?.totalCash || 0;

      // Source 3: Counter sale orders cash (per-order amounts)
      if (col.counterSalesCollection?.orders?.length > 0) {
        for (const order of col.counterSalesCollection.orders) {
          actualTotalCollected += order.cashCollection?.totalCash || order.totalCollected || 0;
        }
      }

      // Source 4: Credit received cash + counter sales cash (from common collection)
      const creditRcvCash = col.commonCollection?.creditReceivedCash || col.creditReceivedCash || 0;
      const ctrSalesCashCommon = col.commonCollection?.counterSalesCash || col.counterSalesCash || 0;
      actualTotalCollected += creditRcvCash + ctrSalesCashCommon;

      // Source 5: Bounce received cash
      actualTotalCollected += col.commonCollection?.bounceReceivedCash || col.bounceReceivedCash || 0;
    }

    // Get cash expenses (filtered by date if provided)
    const cashExpenses = await Expense.find({
      paymentMode: 'Cash',
      ...expenseDateFilter
    }).select('denominations amount').lean();
    
    console.log(`💸 Found ${cashExpenses.length} cash expenses${startDate || endDate ? ` (filtered: ${startDate || 'any'} to ${endDate || 'any'})` : ' (ALL TIME)'}`);
    
    // Aggregate denominations used in expenses
    let totalCoinsUsed = 0;
    for (const expense of cashExpenses) {
      if (expense.denominations) {
        for (const key of Object.keys(used)) {
          used[key] += expense.denominations[key] || 0;
        }
        // Calculate total coins used - support both new and old format
        if (expense.denominations.coins !== undefined && expense.denominations.coins > 0) {
          // New format: coins is already the total amount
          totalCoinsUsed += parseFloat(expense.denominations.coins) || 0;
        } else {
          // Old format fallback: calculate from individual coin fields
          totalCoinsUsed += (expense.denominations.coin10 || 0) * 10;
          totalCoinsUsed += (expense.denominations.coin5 || 0) * 5;
          totalCoinsUsed += (expense.denominations.coin2 || 0) * 2;
          totalCoinsUsed += (expense.denominations.coin1 || 0) * 1;
        }
      }
    }
    
    // Calculate available denominations (notes only, coins handled separately)
    const available = {};
    for (const key of Object.keys(collected)) {
      const usedCount = used[key] || 0;
      available[key] = Math.max(0, collected[key] - usedCount);
    }
    
    // Calculate coins available (as total amount, not individual counts)
    const totalCoinsAvailable = Math.max(0, totalCoinsCollected - totalCoinsUsed);
    
    // Calculate totals
    const denominationValues = {
      note2000: 2000, note500: 500, note200: 200, note100: 100,
      note50: 50, note20: 20, note10: 10
    };
    
    let totalCollectedAmount = 0;
    let totalUsedAmount = 0;
    let totalAvailableAmount = 0;
    
    for (const key of Object.keys(denominationValues)) {
      totalCollectedAmount += collected[key] * denominationValues[key];
      totalUsedAmount += (used[key] || 0) * denominationValues[key];
      totalAvailableAmount += available[key] * denominationValues[key];
    }
    
    // Add coins to totals
    totalCollectedAmount += totalCoinsCollected;
    totalUsedAmount += totalCoinsUsed;
    totalAvailableAmount += totalCoinsAvailable;
    
    // Actual totals using real amount fields (accurate regardless of denomination entry)
    const actualTotalExpenses = cashExpenses.reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);
    const actualTotalAvailable = Math.max(0, actualTotalCollected - actualTotalExpenses);

    const rangeLabel = (startDate || endDate) ? `(${startDate || 'any'} to ${endDate || 'any'})` : '(All Time)';
    console.log(`📊 Denominations Summary ${rangeLabel}:`);
    console.log(`   Collected (actual amounts): ₹${actualTotalCollected}`);
    console.log(`   Used (actual amounts): ₹${actualTotalExpenses}`);
    console.log(`   Available (actual): ₹${actualTotalAvailable}`);
    
    return successResponse(res, 200, 'Available denominations retrieved successfully', {
      collected: { ...collected, coins: totalCoinsCollected },
      used: { ...used, coinsTotal: totalCoinsUsed },
      available: { ...available, coins: totalCoinsAvailable },
      expenseCount: cashExpenses.length,
      totals: {
        totalCollected: actualTotalCollected,
        totalUsed: actualTotalExpenses,
        totalAvailable: actualTotalAvailable
      }
    });
  } catch (error) {
    console.error('Error fetching available denominations:', error);
    return errorResponse(res, 500, error.message);
  }
};

export default {
  createExpense,
  getAllExpenses,
  getExpenseById,
  updateExpense,
  deleteExpense,
  getDailySummary,
  getMonthlySummary,
  approveExpense,
  rejectExpense,
  getAvailableDenominations
};
