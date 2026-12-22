/**
 * CreditLedger Model
 * Transaction-based credit tracking system with blockchain-like audit trail
 * Tracks every credit transaction: given, received, cheque allocations, bounces, etc.
 */

import mongoose from 'mongoose';

const creditLedgerSchema = new mongoose.Schema({
  // Customer Information
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    required: false, // Not required for Counter Sales
    refPath: 'customerType'
  },
  customerName: {
    type: String,
    required: true,
    trim: true,
    index: true
  },
  customerType: {
    type: String,
    required: true,
    enum: ['Retailer', 'Wholesaler', 'Other', 'Counter Sale'],
    index: true
  },
  
  // Transaction Type
  transactionType: {
    type: String,
    required: true,
    enum: [
      'CREDIT_GIVEN',        // Credit given during sale
      'CREDIT_RECEIVED',     // Credit payment received (cash/cheque/advance applied)
      'CHEQUE_BOUNCE',       // Reversal due to cheque bounce
      'ADJUSTMENT',          // Manual adjustment by admin
      'BILL_CANCELLED',      // Partial or full bill cancellation (reduces credit)
      'ADVANCE_APPLIED'      // Offsetting entry when advance is used to pay an invoice
    ],
    index: true
  },
  
  // Amount (Positive = Credit Given/Added, Negative = Credit Received/Reduced)
  amount: {
    type: Number,
    required: true
  },
  
  // Invoice Details
  invoiceNumber: {
    type: String,
    trim: true,
    index: true
  },
  invoiceDate: {
    type: Date,
    index: true
  },
  
  // Driver Context (Who gave/collected credit)
  driverId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver',
    index: true
  },
  driverName: {
    type: String,
    trim: true
  },
  managerName: {
    type: String,
    trim: true
  },
  
  // Payment Details (for CREDIT_RECEIVED transactions)
  paymentMode: {
    type: String,
    enum: ['CASH', 'CHEQUE', 'ONLINE', 'ICICI', 'UNION', 'OTHER', null],
    default: null
  },
  
  // Cheque Details (if payment was by cheque)
  chequeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ChequeManagement'
  },
  chequeNumber: {
    type: String,
    trim: true
  },
  chequeDate: {
    type: Date
  },
  bankName: {
    type: String,
    trim: true
  },
  
  // Source Tracking
  source: {
    type: String,
    enum: [
      'COUNTER_SALE', 
      'PICKLIST_SALE', 
      'MANUAL_SALE', 
      'COLLECTION_BIFURCATION', 
      'CHEQUE_BOUNCE', 
      'MANUAL_ADJUSTMENT',
      'COUNTER_SALE_BIFURCATION',
      'COUNTER_SALE_BOUNCE_RECOVERY',
      'COUNTER_SALE_BILL_CANCEL'
    ],
    required: true,
    index: true
  },
  collectionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CashCollection'
  },
  
  // Balance Tracking (Running Balance)
  runningBalance: {
    type: Number,
    required: true,
    default: 0
  },
  previousBalance: {
    type: Number,
    required: true,
    default: 0
  },
  
  // Description/Notes
  description: {
    type: String,
    trim: true,
    maxlength: 500
  },
  
  // Transaction Date (optional override - used for ICICI/UNION bank payments where date may differ from createdAt)
  transactionDate: {
    type: Date,
    default: null,
    index: true
  },
  
  // Metadata
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  }
}, {
  timestamps: true
});

// Compound Indexes for efficient queries
creditLedgerSchema.index({ customerId: 1, createdAt: -1 }); // Customer ledger history
creditLedgerSchema.index({ customerId: 1, invoiceNumber: 1 }); // Invoice-wise tracking
creditLedgerSchema.index({ driverId: 1, createdAt: -1 }); // Driver-wise credit tracking
creditLedgerSchema.index({ chequeId: 1 }); // Cheque-related transactions
creditLedgerSchema.index({ transactionType: 1, createdAt: -1 }); // Transaction type analysis
creditLedgerSchema.index({ customerType: 1, customerId: 1 }); // Customer type segregation
creditLedgerSchema.index({ customerType: 1, createdAt: -1 }); // Counter Sale credit aggregations
// Performance: invoice balance lookups (getInvoiceBalance and getDayWiseInvoiceReport)
creditLedgerSchema.index({ invoiceNumber: 1, transactionType: 1 }); // Invoice balance batch aggregation
creditLedgerSchema.index({ customerId: 1, transactionType: 1 });   // Customer outstanding invoices batch
creditLedgerSchema.index({ transactionType: 1, invoiceNumber: 1, createdAt: -1 }); // Day-wise report sort
// Performance: all-entries-pdf sort uses { customerName: 1, createdAt: 1 }
creditLedgerSchema.index({ customerName: 1, createdAt: 1 }); // PDF party-wise sort
// Virtual for transaction direction
creditLedgerSchema.virtual('direction').get(function() {
  return this.amount > 0 ? 'DEBIT' : 'CREDIT';
});

// Method to get formatted amount
creditLedgerSchema.methods.getFormattedAmount = function() {
  return Math.abs(this.amount);
};

// Static method to calculate customer's current balance
creditLedgerSchema.statics.getCurrentBalance = async function(customerId) {
  const latestEntry = await this.findOne({ customerId })
    .sort({ createdAt: -1 })
    .select('runningBalance');
  
  return latestEntry ? latestEntry.runningBalance : 0;
};

// Static method to get invoice balance
creditLedgerSchema.statics.getInvoiceBalance = async function(invoiceNumber) {
  const entries = await this.find({ invoiceNumber })
    .sort({ createdAt: 1 })
    .select('transactionType amount createdAt invoiceNumber paymentMode source description remarks transactionDate')
    .lean();
  
  if (entries.length === 0) return null;
  
  const totalGiven = entries
    .filter(e => e.transactionType === 'CREDIT_GIVEN')
    .reduce((sum, e) => sum + Math.abs(e.amount), 0);
  
  const totalReceived = entries
    .filter(e => e.transactionType === 'CREDIT_RECEIVED')
    .reduce((sum, e) => sum + Math.abs(e.amount), 0);
  
  const bounceReversals = entries
    .filter(e => e.transactionType === 'CHEQUE_BOUNCE')
    .reduce((sum, e) => sum + Math.abs(e.amount), 0);
  
  const billCancelled = entries
    .filter(e => e.transactionType === 'BILL_CANCELLED')
    .reduce((sum, e) => sum + Math.abs(e.amount), 0);
  const advanceApplied = entries
    .filter(e => e.transactionType === 'ADVANCE_APPLIED')
    .reduce((sum, e) => sum + Math.abs(e.amount), 0);
  const adjustments = entries
    .filter(e => e.transactionType === 'ADJUSTMENT')
    .reduce((sum, e) => sum + e.amount, 0);
  const paidAmount = totalReceived + billCancelled - bounceReversals - advanceApplied - adjustments;

  return {
    invoiceNumber,
    totalAmount: totalGiven,
    paidAmount,
    remainingBalance: totalGiven - paidAmount,
    transactions: entries
  };
};

const CreditLedger = mongoose.model('CreditLedger', creditLedgerSchema);

export default CreditLedger;
