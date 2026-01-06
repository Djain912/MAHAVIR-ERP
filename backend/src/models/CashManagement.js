/**
 * Cash Management Model
 * Track all cash collections with reconciliation and variance tracking
 */

import mongoose from 'mongoose';

const cashManagementSchema = new mongoose.Schema({
  // Reference to cash collection
  collectionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CashCollection',
    index: true
  },
  
  // Reference to expense (for expense deductions)
  expenseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Expense',
    index: true
  },
  
  // Reference to retailer
  retailerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Retailer',
    index: true
  },
  
  // Reference to driver
  driverId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver',
    index: true
  },
  
  // Transaction type: Collection (incoming) or Expense (outgoing)
  transactionType: {
    type: String,
    enum: ['Collection', 'Expense'],
    default: 'Collection',
    index: true
  },
  
  // Cash details
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  
  collectionDate: {
    type: Date,
    required: true,
    index: true
  },
  
  // Source of cash
  source: {
    type: String,
    enum: ['Direct Collection', 'Bill Payment', 'Credit Recovery', 'Advance Payment', 'Expense Deduction'],
    default: 'Direct Collection'
  },
  
  // Reconciliation status
  reconciliationStatus: {
    type: String,
    enum: ['Pending', 'Verified', 'Reconciled', 'Discrepancy'],
    default: 'Pending',
    index: true
  },
  
  // Variance tracking
  expectedAmount: {
    type: Number,
    default: 0
  },
  
  variance: {
    type: Number,
    default: 0
  },
  
  // Denomination breakdown (optional for detailed tracking)
  denominations: [{
    note: Number,
    count: Number,
    amount: Number
  }],
  
  // Coins amount
  coins: {
    type: Number,
    default: 0
  },
  
  // Bank deposit details
  depositedToBank: {
    type: Boolean,
    default: false
  },
  
  depositDate: {
    type: Date
  },
  
  bankName: {
    type: String,
    trim: true
  },
  
  depositSlipNumber: {
    type: String,
    trim: true
  },
  
  // Additional info
  remarks: {
    type: String,
    trim: true
  },
  
  // Audit fields
  verifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  
  verifiedAt: {
    type: Date
  },
  
  reconciledBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  
  reconciledAt: {
    type: Date
  },
  
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  
  modifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Indexes for better query performance
cashManagementSchema.index({ collectionDate: -1, reconciliationStatus: 1 });
cashManagementSchema.index({ driverId: 1, collectionDate: -1 });
cashManagementSchema.index({ retailerId: 1, collectionDate: -1 });

// Static methods for summary and reports
cashManagementSchema.statics.getSummary = async function(startDate, endDate) {
  return await this.aggregate([
    {
      $match: {
        collectionDate: {
          $gte: new Date(startDate),
          $lte: new Date(endDate)
        }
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
  ]);
};

cashManagementSchema.statics.getDriverWiseSummary = async function(startDate, endDate) {
  return await this.aggregate([
    {
      $match: {
        collectionDate: {
          $gte: new Date(startDate),
          $lte: new Date(endDate)
        }
      }
    },
    {
      $group: {
        _id: '$driverId',
        totalCollections: { $sum: 1 },
        totalAmount: { $sum: '$amount' },
        totalVariance: { $sum: '$variance' }
      }
    },
    {
      $lookup: {
        from: 'drivers',
        localField: '_id',
        foreignField: '_id',
        as: 'driver'
      }
    },
    {
      $unwind: '$driver'
    },
    {
      $project: {
        driverName: '$driver.name',
        totalCollections: 1,
        totalAmount: 1,
        totalVariance: 1
      }
    }
  ]);
};

const CashManagement = mongoose.model('CashManagement', cashManagementSchema);

export default CashManagement;
