/**
 * ChequeManagement Model
 * Tracks all cheques received from retailers with status management
 */

import mongoose from 'mongoose';

const chequeManagementSchema = new mongoose.Schema({
  chequeNumber: {
    type: String,
    required: [true, 'Cheque number is required'],
    trim: true,
    minlength: [1, 'Cheque number cannot be empty'],
    validate: {
      validator: function(v) {
        // Reject all-zero cheque numbers like "0", "00", "000000"
        if (!v || /^0+$/.test(v.trim())) return false;
        return true;
      },
      message: 'Cheque number cannot be all zeros'
    }
  },
  amount: {
    type: Number,
    required: [true, 'Amount is required'],
    min: [0, 'Amount cannot be negative']
  },
  depositDate: {
    type: Date,
    required: [true, 'Deposit date is required']
  },
  bankName: {
    type: String,
    required: [true, 'Bank name is required'],
    trim: true
  },
  branchName: {
    type: String,
    trim: true
  },
  accountNumber: {
    type: String,
    trim: true
  },
  ifscCode: {
    type: String,
    trim: true,
    uppercase: true
  },
  
  // Reference data
  saleId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sale'
  },
  retailerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Retailer'
  },
  wholesalerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Wholesaler'
  },
  retailerName: {
    type: String,
    trim: true
  },
  shopType: {
    type: String,
    enum: ['Retailer', 'Wholesaler'],
    trim: true
  },
  driverId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver'
  },
  driverName: {
    type: String,
    trim: true
  },
  collectionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CashCollection'
  },
  source: {
    type: String,
    enum: ['Direct Collection', 'Bounce Recovery', 'Credit Recovery', 'Manual Entry', 'Sale'],
    default: 'Manual Entry'
  },
  autoCreated: {
    type: Boolean,
    default: false
  },
  createdFrom: {
    type: String,
    default: 'Manual Entry'
  },
  
  // Cheque status tracking
  status: {
    type: String,
    enum: ['Pending', 'Deposited', 'Cleared', 'Bounced', 'Cancelled'],
    default: 'Pending'
  },
  
  // Photo evidence
  chequePhotoUrl: {
    type: String,
    trim: true
  },
  
  // Status tracking
  depositedAt: {
    type: Date
  },
  depositedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver'
  },
  
  clearedAt: {
    type: Date
  },
  clearedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver'
  },
  
  bouncedAt: {
    type: Date
  },
  bouncedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver'
  },
  bounceReason: {
    type: String,
    trim: true
  },
  
  // Bounce Recovery Tree Structure
  parentChequeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ChequeManagement'
  },
  isRecoveryCheque: {
    type: Boolean,
    default: false
  },
  bounceRecoveryMethod: {
    type: String,
    enum: ['Cash', 'Cheque', 'Online', 'Credit Adjustment', 'Other'],
    trim: true
  },
  recoveryAmount: {
    type: Number,
    min: [0, 'Recovery amount cannot be negative']
  },
  recoveryDate: {
    type: Date
  },
  recoveryCollectionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CashCollection'
  },
  totalRecovered: {
    type: Number,
    default: 0,
    min: [0, 'Total recovered cannot be negative']
  },
  outstandingAmount: {
    type: Number,
    default: 0,
    min: [0, 'Outstanding amount cannot be negative']
  },
  // Bounce fine (₹590 added when cheque bounces)
  bounceFine: {
    type: Number,
    default: 0,
    min: [0, 'Bounce fine cannot be negative']
  },
  
  // Notes and remarks
  remarks: {
    type: String,
    maxlength: [500, 'Remarks cannot exceed 500 characters']
  },
  
  // Counter Sale Order Reference
  counterSaleOrderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CounterSaleOrder'
  },
  
  // Bill Reference (for tracking which section the cheque belongs to)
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
  
  // Credit Management Reference (for updating when cleared)
  creditManagementId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CreditManagement'
  },
  
  // Flag to track if credit has been updated for this cheque
  creditUpdated: {
    type: Boolean,
    default: false
  },
  
  // NEW: Multi-Invoice Allocation (One cheque can clear multiple invoices)
  allocations: [{
    invoiceNumber: {
      type: String,
      trim: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: 'allocations.customerType'
    },
    customerName: {
      type: String,
      trim: true
    },
    customerType: {
      type: String,
      enum: ['Retailer', 'Wholesaler']
    },
    creditLedgerEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CreditLedger'
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  
  // Track credit ledger entries created by this cheque
  creditLedgerEntries: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CreditLedger'
  }],
  
  // Audit trail
  statusHistory: [{
    status: {
      type: String,
      enum: ['Pending', 'Deposited', 'Cleared', 'Bounced', 'Cancelled']
    },
    changedAt: {
      type: Date,
      default: Date.now
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver'
    },
    remarks: String
  }],
  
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

// Indexes for performance
chequeManagementSchema.index({ depositDate: -1, status: 1 }); // Date filtering with status
chequeManagementSchema.index({ status: 1, depositDate: -1 }); // Status reports
chequeManagementSchema.index({ retailerId: 1, depositDate: -1 }); // Retailer cheque history
chequeManagementSchema.index({ driverId: 1, depositDate: -1 }); // Driver cheque collection
chequeManagementSchema.index({ chequeNumber: 1 }); // Cheque number search (removed unique constraint)
chequeManagementSchema.index({ bankName: 1, depositDate: -1 }); // Bank-wise reports
chequeManagementSchema.index({ createdAt: -1 }); // Recent cheques
chequeManagementSchema.index({ wholesalerId: 1, depositDate: -1 }); // Wholesaler cheque history (mirrors retailerId index)
// NEW: collectionId is used in duplicate-check on every cheque auto-creation
chequeManagementSchema.index({ collectionId: 1, chequeNumber: 1 });

// Pre-save middleware to add to status history
chequeManagementSchema.pre('save', function(next) {
  if (this.isModified('status')) {
    const statusChangedAt = this._statusChangeDate || new Date();
    this.statusHistory.push({
      status: this.status,
      changedAt: statusChangedAt,
      changedBy: this.modifiedBy || null,
      remarks: this.statusChangeRemarks || ''
    });
    
    // Update status timestamps
    if (this.status === 'Cleared') {
      this.clearedAt = this.clearedAt || statusChangedAt;
      this.clearedBy = this.modifiedBy;
    } else if (this.status === 'Bounced') {
      this.bouncedAt = this.bouncedAt || statusChangedAt;
      this.bouncedBy = this.modifiedBy;
    } else if (this.status === 'Deposited') {
      this.depositedAt = this.depositedAt || statusChangedAt;
      this.depositedBy = this.modifiedBy;
    }
  }
  next();
});

// Static method to get summary by date range
chequeManagementSchema.statics.getSummary = async function(startDate, endDate) {
  // Build match query - only filter by date if provided
  const matchQuery = {};
  
  if (startDate && endDate) {
    matchQuery.depositDate = {
      $gte: new Date(startDate),
      $lte: new Date(endDate)
    };
  } else if (startDate) {
    matchQuery.depositDate = { $gte: new Date(startDate) };
  } else if (endDate) {
    matchQuery.depositDate = { $lte: new Date(endDate) };
  }
  // If no dates provided, get ALL cheques
  
  return await this.aggregate([
    {
      $match: matchQuery
    },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        totalAmount: { $sum: '$amount' }
      }
    }
  ]);
};

// Static method to get bank-wise summary
chequeManagementSchema.statics.getBankWiseSummary = async function(startDate, endDate) {
  // Build match query - only filter by date if provided
  const matchQuery = {};
  
  if (startDate && endDate) {
    matchQuery.depositDate = {
      $gte: new Date(startDate),
      $lte: new Date(endDate)
    };
  } else if (startDate) {
    matchQuery.depositDate = { $gte: new Date(startDate) };
  } else if (endDate) {
    matchQuery.depositDate = { $lte: new Date(endDate) };
  }
  
  return await this.aggregate([
    {
      $match: matchQuery
    },
    {
      $group: {
        _id: {
          bankName: '$bankName',
          status: '$status'
        },
        count: { $sum: 1 },
        totalAmount: { $sum: '$amount' }
      }
    },
    {
      $sort: { '_id.bankName': 1, '_id.status': 1 }
    }
  ]);
};

const ChequeManagement = mongoose.model('ChequeManagement', chequeManagementSchema);

export default ChequeManagement;
