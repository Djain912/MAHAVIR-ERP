/**
 * Credit Management Model
 * Track credit given to retailers/wholesalers and their payments
 */

import mongoose from 'mongoose';

const creditManagementSchema = new mongoose.Schema({
  // Party reference (Retailer or Wholesaler)
  partyType: {
    type: String,
    enum: ['Retailer', 'Wholesaler', 'Other'],
    required: true,
    index: true
  },
  
  partyId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: 'partyType',
    index: true
  },
  
  // Party details (denormalized for quick access)
  partyName: {
    type: String,
    required: true,
    trim: true
  },
  
  partyCode: {
    type: String,
    trim: true
  },
  
  contactNumber: {
    type: String,
    trim: true
  },
  
  address: {
    type: String,
    trim: true
  },
  
  // Credit limit and balance
  creditLimit: {
    type: Number,
    default: 0,
    min: 0
  },
  
  totalCreditGiven: {
    type: Number,
    default: 0,
    min: 0
  },
  
  totalPaymentReceived: {
    type: Number,
    default: 0,
    min: 0
  },
  
  outstandingBalance: {
    type: Number,
    default: 0
  },

  // Advance balance: amount received but not yet applied to any invoice
  // Incremented when payment has unallocated remainder
  // Decremented when advance is applied to an invoice
  advanceBalance: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Status
  creditStatus: {
    type: String,
    enum: ['Active', 'Overdue', 'Blocked', 'Cleared', 'Advance'],
    default: 'Active',
    index: true
  },
  
  // Credit history (transactions)
  transactions: [{
    transactionType: {
      type: String,
      enum: ['Credit Given', 'Payment Received', 'Credit Adjustment', 'Discount Given', 'bill_cancelled', 'Bill Cancelled']
    },
    amount: {
      type: Number,
      required: true
    },
    date: {
      type: Date,
      default: Date.now
    },
    collectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CashCollection'
    },
    paymentMethod: {
      type: String,
      enum: ['Cash', 'Cheque', 'Online', 'Credit Adjustment', 'Adjustment']
    },
    chequeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChequeManagement'
    },
    billReference: {
      type: { 
        type: String, 
        enum: ['Picklist', 'Manual', 'Counter'] 
      },
      section: { 
        type: String, 
        enum: ['picklist', 'manualProducts', 'counterSales'] 
      },
      billNumber: String,
      dispatchId: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Dispatch' 
      }
    },
    remarks: String,
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver'
    }
  }],
  
  // Last transaction date
  lastCreditDate: {
    type: Date
  },
  
  lastPaymentDate: {
    type: Date
  },
  
  // Overdue tracking
  overdueAmount: {
    type: Number,
    default: 0
  },
  
  daysPastDue: {
    type: Number,
    default: 0
  },
  
  // Credit terms
  paymentTermsDays: {
    type: Number,
    default: 30
  },
  
  // Additional info
  remarks: {
    type: String,
    trim: true
  },
  
  // Audit fields
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver'
  },
  
  modifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver'
  }
}, {
  timestamps: true
});

// Compound indexes
creditManagementSchema.index({ partyType: 1, partyId: 1 }, { unique: true });
creditManagementSchema.index({ creditStatus: 1, outstandingBalance: -1 });
creditManagementSchema.index({ partyName: 'text', partyCode: 'text' });
creditManagementSchema.index({ outstandingBalance: -1, creditStatus: 1 }); // Top debtors sort (getTopDebtors)
creditManagementSchema.index({ partyType: 1, creditStatus: 1 }); // Filter Retailer/Wholesaler by status
creditManagementSchema.index({ lastCreditDate: -1 }); // Recent credit activity
creditManagementSchema.index({ lastPaymentDate: -1 }); // Recent payment activity
creditManagementSchema.index({ daysPastDue: -1, creditStatus: 1 }); // Overdue sorting

// Pre-save middleware to calculate outstanding balance
creditManagementSchema.pre('save', function(next) {
  this.outstandingBalance = this.totalCreditGiven - this.totalPaymentReceived;
  
  // Update credit status based on balance
  if (this.outstandingBalance < 0) {
    this.creditStatus = 'Advance'; // Paid more than billed — in advance
  } else if (this.outstandingBalance === 0) {
    this.creditStatus = 'Cleared';
  } else if (this.outstandingBalance > this.creditLimit && this.creditLimit > 0) {
    this.creditStatus = 'Blocked';
  } else if (this.daysPastDue > this.paymentTermsDays) {
    this.creditStatus = 'Overdue';
  } else if (['Cleared', 'Advance'].includes(this.creditStatus) && this.outstandingBalance > 0) {
    this.creditStatus = 'Active';
  }
  
  next();
});

// Static methods
creditManagementSchema.statics.getSummary = async function(filters = {}) {
  const match = {};
  
  if (filters.partyType) match.partyType = filters.partyType;
  if (filters.creditStatus) match.creditStatus = filters.creditStatus;
  
  return await this.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$creditStatus',
        count: { $sum: 1 },
        totalOutstanding: { $sum: '$outstandingBalance' },
        totalCreditGiven: { $sum: '$totalCreditGiven' },
        totalPaymentReceived: { $sum: '$totalPaymentReceived' }
      }
    }
  ]);
};

creditManagementSchema.statics.getTopDebtors = async function(limit = 10) {
  return await this.find({ outstandingBalance: { $gt: 0 } })
    .sort({ outstandingBalance: -1 })
    .limit(limit)
    .select('partyType partyName partyCode outstandingBalance daysPastDue creditStatus');
};

const CreditManagement = mongoose.model('CreditManagement', creditManagementSchema);

export default CreditManagement;
