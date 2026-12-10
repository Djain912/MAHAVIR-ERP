/**
 * Expense Controller
 * Handle daily expense operations
 */

import Expense from '../models/Expense.js';
import Driver from '../models/Driver.js';
import CashManagement from '../models/CashManagement.js';
import { getCashAllocations } from '../services/cashCollectionService.js';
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
    const { startDate, endDate, category, status, createdBy, paymentMode, page = 1, limit = 50 } = req.query;
    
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
    if (paymentMode) filter.paymentMode = paymentMode;
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [expenses, byCategoryAgg] = await Promise.all([
      Expense.find(filter)
        .populate('createdBy', 'name role')
        .populate('approvedBy', 'name role')
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      Expense.aggregate([
        { $match: filter },
        { $group: { _id: '$category', count: { $sum: 1 }, amount: { $sum: '$amount' } } }
      ])
    ]);

    const byCategory = {};
    let total = 0;
    let totalAmountAll = 0;
    byCategoryAgg.forEach(b => {
      byCategory[b._id || 'Others'] = { count: b.count, amount: b.amount };
      total += b.count || 0;
      totalAmountAll += b.amount || 0;
    });

    const summary = {
      totalExpenses: total,
      totalAmount: totalAmountAll,
      byCategory
    };
    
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
  const session = await Expense.startSession();
  try {
    if (req.user?.role !== 'Admin') return errorResponse(res, 403, 'Only admin users can edit expenses');
    let expense;
    await session.withTransaction(async () => {
      expense = await Expense.findById(req.params.id).populate('createdBy', 'name role').session(session);
      if (!expense) throw Object.assign(new Error('Expense not found'), { statusCode: 404 });
      if (expense.createdBy?.role !== 'Admin') {
        throw Object.assign(new Error('Edit driver expenses from their settlement'), { statusCode: 403 });
      }
      const fields = ['date', 'category', 'amount', 'description', 'paymentMode', 'denominations'];
      for (const field of fields) {
        if (req.body[field] !== undefined) expense.set(field, req.body[field]);
      }
      const cash = expense.paymentMode === 'Cash' && expense.status !== 'Rejected';
      const notes = [2000, 500, 200, 100, 50, 20, 10];
      const denominations = notes.map(note => ({
        note, count: Number(expense.denominations?.[`note${note}`]) || 0,
        amount: note * (Number(expense.denominations?.[`note${note}`]) || 0)
      })).filter(denomination => denomination.count !== 0);
      const coins = Number(expense.denominations?.coins) ||
        (Number(expense.denominations?.coin10) || 0) * 10 + (Number(expense.denominations?.coin5) || 0) * 5
        + (Number(expense.denominations?.coin2) || 0) * 2 + (Number(expense.denominations?.coin1) || 0);
      if (cash && Math.abs(denominations.reduce((sum, denomination) => sum + denomination.amount, 0) + coins - expense.amount) > 0.01) {
        throw new Error('Cash denomination total must match the expense amount');
      }
      await expense.save({ session });
      if (cash && expense.amount > 0) {
        await CashManagement.updateOne({ expenseId: expense._id }, {
          $set: {
            transactionType: 'Expense', amount: expense.amount, collectionDate: expense.date,
            source: 'Expense Deduction', reconciliationStatus: 'Verified', denominations, coins,
            remarks: `${expense.category}: ${expense.description || ''}`, modifiedBy: req.user.id
          },
          $setOnInsert: { createdBy: expense.createdBy._id }
        }, { session, upsert: true });
      } else {
        await CashManagement.deleteMany({ expenseId: expense._id }, { session });
      }
    });
    return successResponse(res, 200, 'Expense updated successfully', expense);
  } catch (error) {
    console.error('Error updating expense:', error);
    return errorResponse(res, error.statusCode || 400, error.message);
  } finally {
    await session.endSession();
  }
};

/**
 * Delete expense
 * DELETE /api/expenses/:id
 */
export const deleteExpense = async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id)
      .populate('createdBy', 'name role');
    
    if (!expense) {
      return errorResponse(res, 404, 'Expense not found');
    }

    const isAdminCreatedExpense = expense.createdBy?.role === 'Admin';
    if (!isAdminCreatedExpense) {
      return errorResponse(res, 403, 'Only admin-created expenses can be deleted');
    }

    if (req.user?.role !== 'Admin') {
      return errorResponse(res, 403, 'Only admin users can delete expenses');
    }

    await Expense.findByIdAndDelete(req.params.id);
    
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
    const { startDate, endDate, driverId } = req.query;
    
    // Build expense date filter if provided
    let expenseDateFilter = {};
    
    if (startDate || endDate) {
      expenseDateFilter.date = {};
      
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        expenseDateFilter.date.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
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
    
    // Use the SAME source-of-truth aggregation as Cash Collections page
    // so Total Cash Collected / Net Available / Denomination cards never drift.
    const allocations = await getCashAllocations({
      ...(driverId ? { driverId } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {})
    });

    const allocationSummary = allocations?.summary || {};
    const rawItems = allocations?.items || [];

    const noteValueToKey = {
      2000: 'note2000',
      500: 'note500',
      200: 'note200',
      100: 'note100',
      50: 'note50',
      20: 'note20',
      10: 'note10'
    };

    // Calculate raw collected exactly like the Cash Collections frontend to ensure no divergence
    for (const item of rawItems) {
      for (const denom of item.denominations || []) {
        const key = noteValueToKey[Number(denom.noteValue)];
        if (key) collected[key] += Number(denom.noteCount) || 0;
      }
      totalCoinsCollected += Number(item.coins) || 0;
    }

    // Still use backend's actual aggregated amount as source-of-truth total
    const actualTotalCollected = Number(allocationSummary.totalCashAllocated) || 0;

    console.log(`📊 Cash source totals${startDate || endDate ? ` (filtered: ${startDate || 'any'} to ${endDate || 'any'})` : ' (ALL TIME)'}: collected=₹${actualTotalCollected}, items=${allocationSummary.totalItems || 0}`);

    // Map noteValue to denomination key
    // Exclude driver/settlement expenses (already removed before cash reaches cash collections).
    // Deduct only true admin cash expenses from Net Available.
    const driverIds = await Driver.distinct('_id', { role: 'Driver' });

    // Get cash expenses (filtered by date if provided)
    const cashExpenses = await Expense.find({
      ...(req.query.excludeExpenseId ? { _id: { $ne: req.query.excludeExpenseId } } : {}),
      paymentMode: 'Cash',
      status: { $ne: 'Rejected' },
      ...expenseDateFilter,
      $and: [
        { createdBy: { $nin: driverIds } },
        { remarks: { $not: /auto-created from cash collection bifurcation/i } },
        { description: { $not: /from driver collection/i } }
      ]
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
