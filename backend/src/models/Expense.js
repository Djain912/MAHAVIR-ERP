/**
 * Expense Model
 * Track daily expenses with categories and cash denominations
 */

import mongoose from 'mongoose';

const expenseSchema = new mongoose.Schema({
  // Date of expense
  date: {
    type: Date,
    required: true,
    default: Date.now
  },
  
  // Expense category/header
  category: {
    type: String,
    enum: [
      'Coins',
      'Union Bank Deposit',
      'Loder Lunch',
      'Extra Loder',
      'Salary',
      'Tea',
      'Home Exp',
      'Gadi Exp',
      'Office Exp',
      'RTGS',
      'VC Exp',
      'Cut',
      'RTO Fine',
      'Others'
    ],
    required: true
  },
  
  // Sub-category or description
  subCategory: {
    type: String,
    trim: true
  },
  
  // Description of expense
  description: {
    type: String,
    trim: true
  },
  
  // Total amount
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  
  // Cash denominations breakdown
  denominations: {
    note2000: { type: Number, default: 0 },
    note500: { type: Number, default: 0 },
    note200: { type: Number, default: 0 },
    note100: { type: Number, default: 0 },
    note50: { type: Number, default: 0 },
    note20: { type: Number, default: 0 },
    note10: { type: Number, default: 0 },
    // Single coins field (total amount, not counts) - replaces coin10/coin5/coin2/coin1
    coins: { type: Number, default: 0 },
    // Legacy fields for backward compatibility
    coin10: { type: Number, default: 0 },
    coin5: { type: Number, default: 0 },
    coin2: { type: Number, default: 0 },
    coin1: { type: Number, default: 0 }
  },
  
  // Payment mode
  paymentMode: {
    type: String,
    enum: ['Cash', 'Bank Transfer', 'UPI', 'Cheque', 'Card', 'Other'],
    default: 'Cash'
  },
  
  // Reference number for digital payments
  paymentReference: {
    type: String,
    trim: true
  },
  
  // Paid to
  paidTo: {
    type: String,
    trim: true
  },
  
  // Approved by
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver'
  },
  
  // Created by
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver',
    required: true
  },
  
  // Remarks
  remarks: {
    type: String,
    trim: true
  },
  
  // Receipt/Bill attached
  hasReceipt: {
    type: Boolean,
    default: false
  },
  
  // Status
  status: {
    type: String,
    enum: ['Pending', 'Approved', 'Rejected'],
    default: 'Approved'
  }
}, {
  timestamps: true
});

// Indexes
expenseSchema.index({ date: 1, category: 1 });
expenseSchema.index({ createdBy: 1, date: -1 });
expenseSchema.index({ status: 1 });
// NEW: primary sort path for the list endpoint
expenseSchema.index({ date: -1, createdAt: -1 });
// Indexes for scaling — category filter + date sort, status filter + date sort
expenseSchema.index({ category: 1, date: -1 }); // Category filter then date sort
expenseSchema.index({ status: 1, date: -1 }); // Pending/approved filter with date sort

// Virtual to calculate total from denominations
expenseSchema.virtual('denominationTotal').get(function() {
  const d = this.denominations;
  return (
    (d.note2000 * 2000) +
    (d.note500 * 500) +
    (d.note200 * 200) +
    (d.note100 * 100) +
    (d.note50 * 50) +
    (d.note20 * 20) +
    (d.note10 * 10) +
    (d.coin10 * 10) +
    (d.coin5 * 5) +
    (d.coin2 * 2) +
    (d.coin1 * 1)
  );
});

// Static method to get daily summary with denomination breakdown
expenseSchema.statics.getDailySummary = async function(date) {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);
  
  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);
  
  // Get category-wise summary (all statuses)
  const categoryAgg = await this.aggregate([
    {
      $match: {
        date: { $gte: startOfDay, $lte: endOfDay }
      }
    },
    {
      $group: {
        _id: '$category',
        totalAmount: { $sum: '$amount' },
        count: { $sum: 1 }
      }
    },
    {
      $sort: { totalAmount: -1 }
    }
  ]);
  
  // Get status-wise summary
  const statusAgg = await this.aggregate([
    {
      $match: {
        date: { $gte: startOfDay, $lte: endOfDay }
      }
    },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalAmount: { $sum: '$amount' }
      }
    }
  ]);
  
  // Build byStatus object
  const byStatus = {};
  statusAgg.forEach(item => {
    byStatus[item._id] = item.count;
  });
  
  // Build byCategory object
  const byCategory = {};
  categoryAgg.forEach(item => {
    byCategory[item._id] = {
      amount: item.totalAmount,
      count: item.count
    };
  });
  
  // Calculate totals
  const totalExpenses = categoryAgg.reduce((sum, item) => sum + item.count, 0);
  const totalAmount = categoryAgg.reduce((sum, item) => sum + item.totalAmount, 0);
  
  // Get all cash expenses for denomination tracking
  const cashExpenses = await this.find({
    date: { $gte: startOfDay, $lte: endOfDay },
    paymentMode: 'Cash'
  }).select('denominations amount').lean();
  
  // Aggregate denominations used (notes only - coins handled separately)
  const denominationTotals = {
    note2000: 0, note500: 0, note200: 0, note100: 0,
    note50: 0, note20: 0, note10: 0,
    coins: 0  // Single coins total
  };
  
  for (const expense of cashExpenses) {
    if (expense.denominations) {
      // Sum up note counts
      for (const key of ['note2000', 'note500', 'note200', 'note100', 'note50', 'note20', 'note10']) {
        denominationTotals[key] += expense.denominations[key] || 0;
      }
      // Sum up coins - support both new and old format
      if (expense.denominations.coins !== undefined && expense.denominations.coins > 0) {
        denominationTotals.coins += parseFloat(expense.denominations.coins) || 0;
      } else {
        // Old format fallback
        denominationTotals.coins += (expense.denominations.coin10 || 0) * 10;
        denominationTotals.coins += (expense.denominations.coin5 || 0) * 5;
        denominationTotals.coins += (expense.denominations.coin2 || 0) * 2;
        denominationTotals.coins += (expense.denominations.coin1 || 0) * 1;
      }
    }
  }
  
  return { 
    summary: {
      totalExpenses,
      totalAmount,
      byStatus,
      byCategory
    },
    total: totalAmount,
    cashExpenseCount: cashExpenses.length,
    denominationsUsed: denominationTotals
  };
};

// Static method to get monthly summary
expenseSchema.statics.getMonthlySummary = async function(month, year) {
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0, 23, 59, 59, 999);
  
  const summary = await this.aggregate([
    {
      $match: {
        date: { $gte: startDate, $lte: endDate },
        status: 'Approved'
      }
    },
    {
      $group: {
        _id: {
          category: '$category',
          day: { $dayOfMonth: '$date' }
        },
        totalAmount: { $sum: '$amount' },
        count: { $sum: 1 }
      }
    },
    {
      $sort: { '_id.day': 1 }
    }
  ]);
  
  return summary;
};

const Expense = mongoose.model('Expense', expenseSchema);

export default Expense;
