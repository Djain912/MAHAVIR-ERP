/**
 * RetailerCreditLedger Model
 * Tracks all credit transactions for each retailer
 * Maintains running balance for outstanding credits
 */

import mongoose from 'mongoose';

const retailerCreditLedgerSchema = new mongoose.Schema({
  retailerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Retailer',
    required: [true, 'Retailer ID is required'],
    index: true
  },
  retailerName: {
    type: String,
    required: true,
    trim: true
  },
  collectionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CashCollection',
    index: true
  },
  driverId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver',
    required: [true, 'Driver ID is required']
  },
  driverName: {
    type: String,
    trim: true
  },
  transactionType: {
    type: String,
    enum: ['Credit Given', 'Credit Received', 'Bounce Recovery', 'Manual Adjustment'],
    required: [true, 'Transaction type is required'],
    index: true
  },
  amount: {
    type: Number,
    required: [true, 'Amount is required'],
    min: [0, 'Amount cannot be negative']
  },
  // Positive for Credit Given (retailer owes us)
  // Negative for Credit Received (we receive payment)
  balanceImpact: {
    type: Number,
    required: true
  },
  runningBalance: {
    type: Number,
    required: true,
    default: 0
  },
  description: {
    type: String,
    trim: true,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  referenceNumber: {
    type: String,
    trim: true,
    index: true
  },
  transactionDate: {
    type: Date,
    required: [true, 'Transaction date is required'],
    default: Date.now,
    index: true
  },
  notes: {
    type: String,
    maxlength: [500, 'Notes cannot exceed 500 characters']
  },
  // Audit fields
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Compound indexes for common queries
retailerCreditLedgerSchema.index({ retailerId: 1, transactionDate: -1 });
retailerCreditLedgerSchema.index({ driverId: 1, transactionDate: -1 });
retailerCreditLedgerSchema.index({ transactionType: 1, transactionDate: -1 });
retailerCreditLedgerSchema.index({ retailerId: 1, runningBalance: -1 });

// Pre-save middleware to calculate balance impact
retailerCreditLedgerSchema.pre('save', async function(next) {
  if (this.isNew) {
    // Credit Given = Positive impact (retailer owes us more)
    // Credit Received = Negative impact (retailer owes us less)
    if (this.transactionType === 'Credit Given' || this.transactionType === 'Manual Adjustment') {
      this.balanceImpact = this.amount;
    } else if (this.transactionType === 'Credit Received' || this.transactionType === 'Bounce Recovery') {
      this.balanceImpact = -this.amount;
    }
    
    // Calculate running balance by getting last balance for this retailer
    const lastEntry = await this.constructor.findOne({ retailerId: this.retailerId })
      .sort({ transactionDate: -1, createdAt: -1 });
    
    const previousBalance = lastEntry ? lastEntry.runningBalance : 0;
    this.runningBalance = previousBalance + this.balanceImpact;
  }
  
  next();
});

// Static method to get outstanding balance for a retailer
retailerCreditLedgerSchema.statics.getOutstandingBalance = async function(retailerId) {
  const lastEntry = await this.findOne({ retailerId })
    .sort({ transactionDate: -1, createdAt: -1 });
  
  return lastEntry ? lastEntry.runningBalance : 0;
};

// Static method to get all retailers with outstanding credits
retailerCreditLedgerSchema.statics.getAllOutstanding = async function() {
  return await this.aggregate([
    {
      $sort: { transactionDate: -1, createdAt: -1 }
    },
    {
      $group: {
        _id: '$retailerId',
        retailerName: { $first: '$retailerName' },
        outstandingBalance: { $first: '$runningBalance' },
        lastTransactionDate: { $first: '$transactionDate' },
        totalCreditGiven: {
          $sum: {
            $cond: [
              { $in: ['$transactionType', ['Credit Given', 'Manual Adjustment']] },
              '$amount',
              0
            ]
          }
        },
        totalCreditReceived: {
          $sum: {
            $cond: [
              { $in: ['$transactionType', ['Credit Received', 'Bounce Recovery']] },
              '$amount',
              0
            ]
          }
        }
      }
    },
    {
      $match: {
        outstandingBalance: { $ne: 0 }
      }
    },
    {
      $sort: { outstandingBalance: -1 }
    }
  ]);
};

// Static method to get transaction history for a retailer
retailerCreditLedgerSchema.statics.getRetailerHistory = async function(retailerId, limit = 50) {
  return await this.find({ retailerId })
    .sort({ transactionDate: -1, createdAt: -1 })
    .limit(limit)
    .populate('driverId', 'name phone')
    .populate('createdBy', 'name role');
};

const RetailerCreditLedger = mongoose.model('RetailerCreditLedger', retailerCreditLedgerSchema);

export default RetailerCreditLedger;
