/**
 * CashCollection Model
 * Tracks daily cash collection submitted by driver
 * Supports separate collections for Picklist, Manual Products, and Counter Sales
 * Records denominations, cheques, credits and reconciliation
 * All sub-schemas have automatic timestamps
 */

import mongoose from 'mongoose';

// ========== EXPENSE CATEGORIES ==========
const EXPENSE_CATEGORIES = [
  'Coins',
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
];

// ========== SUB-SCHEMAS ==========

// Driver Expense Item schema (for multiple expenses with categories)
const driverExpenseItemSchema = new mongoose.Schema({
  category: {
    type: String,
    required: true,
    enum: EXPENSE_CATEGORIES
  },
  amount: {
    type: Number,
    required: true,
    min: [0, 'Amount cannot be negative']
  },
  description: String,
  addedAt: {
    type: Date,
    default: Date.now
  }
}, { _id: true, timestamps: true });

// Denomination schema for cash breakdown
const denominationSchema = new mongoose.Schema({
  noteValue: {
    type: Number,
    required: true,
    enum: [10, 20, 50, 100, 200, 500, 2000]
  },
  noteCount: {
    type: Number,
    required: true
  },
  totalValue: {
    type: Number,
    required: true
  }
}, { _id: false });

// Cheque details schema
const chequeSchema = new mongoose.Schema({
  chequeNumber: {
    type: String,
    required: true,
    trim: true
  },
  bankName: {
    type: String,
    required: true,
    trim: true
  },
  chequeDate: {
    type: Date,
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: [0, 'Cheque amount cannot be negative']
  },
  partyName: String,
  partyPhone: String,
  partyType: {
    type: String,
    enum: ['Retailer', 'Wholesaler', 'Customer']
  },
  status: {
    type: String,
    enum: ['Pending', 'Cleared', 'Bounced'],
    default: 'Pending'
  },
  addedAt: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

// Credit details schema
const creditSchema = new mongoose.Schema({
  partyId: mongoose.Schema.Types.ObjectId,
  partyName: {
    type: String,
    required: true
  },
  partyPhone: String,
  partyType: {
    type: String,
    enum: ['Retailer', 'Wholesaler', 'Customer']
  },
  amount: {
    type: Number,
    required: true,
    min: [0, 'Credit amount cannot be negative']
  },
  reason: String,
  addedAt: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

// Bill cancelled item schema
const billCancelItemSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product'
    // Not required - allow adding by name/code only
  },
  productCode: String,
  productName: {
    type: String,
    required: true
  },
  quantity: {
    type: Number,
    required: true
    // Allow negative values for crate returns/adjustments
  },
  maxQuantity: {  // Max qty from the original bill (for validation)
    type: Number,
    default: 0
  },
  price: {
    type: Number,
    default: 0
    // Allow negative values — crate bill-cancel can be entered as negative adjustment
  },
  total: {
    type: Number,
    default: 0
    // Allow negative values — crate returns have negative totals (they add to driver's expected collection)
  },
  // Counter Sale Order reference (for bill-based cancellation)
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CounterSaleOrder'
  },
  orderNumber: String,
  customerName: String,
  reason: String,
  addedAt: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

// Product added schema (for additional products sold)
const productAddedSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  productCode: String,
  productName: {
    type: String,
    required: true
  },
  quantity: {
    type: Number,
    required: true,
    min: [1, 'Quantity must be at least 1']
  },
  price: {
    type: Number,
    required: true,
    validate: {
      validator: function(v) {
        const name = (this.productName || '').toLowerCase();
        return v >= 0 || name.includes('crate');
      },
      message: 'Price cannot be negative'
    }
  },
  total: {
    type: Number,
    required: true,
    validate: {
      validator: function(v) {
        const name = (this.productName || '').toLowerCase();
        return v >= 0 || name.includes('crate');
      },
      message: 'Total cannot be negative'
    }
  },
  addedAt: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

// ========== SIMPLIFIED PAYMENT SCHEMAS (Amount Only) ==========
// For dispatch-type-specific sections - only store amount, no details
const simpleCashCollectionSchema = new mongoose.Schema({
  denominations: [denominationSchema],
  coins: { type: Number, default: 0 },
  totalCash: { type: Number, default: 0 },
  collectedAt: { type: Date, default: Date.now }
}, { _id: false });

// ========== COUNTER SALE SPECIFIC SCHEMA ==========
const counterSaleCollectionSchema = new mongoose.Schema({
  // Counter Sale Order Reference
  counterSaleOrderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CounterSaleOrder',
    required: true
  },
  orderNumber: String,
  customerName: String,
  customerPhone: String,
  customerType: {
    type: String,
    enum: ['Retailer', 'Wholesaler']
  },
  
  // Original order items (stored for display in admin dashboard)
  items: [{
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    productCode: String,
    productName: String,
    quantity: { type: Number, default: 0 },
    pricePerUnit: { type: Number, default: 0 }
  }],
  
  // Expected from this order
  expectedAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Bill Cancelled Items for this order
  billCancelItems: [billCancelItemSchema],
  totalBillCancelAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Products Added for this order
  productsAdded: [productAddedSchema],
  totalProductsAddedAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Cash with Denominations
  cashCollection: simpleCashCollectionSchema,
  
  // Cheque Amount Only (Simplified)
  chequeAmount: { type: Number, default: 0, min: 0 },
  chequeAddedAt: { type: Date, default: Date.now },
  
  // Credit Amount Only (Simplified)
  creditAmount: { type: Number, default: 0, min: 0 },
  creditAddedAt: { type: Date, default: Date.now },
  
  // Online Payment
  onlineCollection: {
    amount: { type: Number, default: 0, min: 0 },
    transactionId: String,
    paymentMethod: { type: String, enum: ['UPI', 'Card', 'NetBanking', 'Other'] },
    collectedAt: { type: Date, default: Date.now }
  },
  
  // Delivery Status
  deliveryStatus: {
    type: String,
    enum: ['Pending', 'Delivered', 'PartialDelivery', 'Returned'],
    default: 'Pending'
  },
  deliveredAt: Date,
  
  // Totals for this order
  totalCollected: { type: Number, default: 0, min: 0 },
  variance: { type: Number, default: 0 },
  
  notes: String,
  submittedAt: { type: Date, default: Date.now }
}, { timestamps: true });

// ========== MAIN CASH COLLECTION SCHEMA ==========
const cashCollectionSchema = new mongoose.Schema({
  // Driver Reference
  driverId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver',
    required: [true, 'Driver ID is required'],
    index: true
  },
  driverName: String,
  driverPhone: String,
  
  // Load/Dispatch References
  driverLoadId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'DriverLoad',
    index: true
  },
  loadNumber: String,
  dispatchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'DriverDispatch'
  },
  pickListId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'PickListExtracted',
    index: true
  },
  
  // Collection Date
  collectionDate: {
    type: Date,
    required: [true, 'Collection date is required'],
    default: Date.now,
    index: true
  },
  
  // ========== PICKLIST COLLECTION ==========
  picklistCollection: {
    pickListId: { type: mongoose.Schema.Types.ObjectId, ref: 'PickListExtracted' },
    pickListNumber: String,
    expectedAmount: { type: Number, default: 0 },
    
    // Bill Cancelled Items
    billCancelItems: [billCancelItemSchema],
    totalBillCancelAmount: { type: Number, default: 0 },
    
    // Products Added
    productsAdded: [productAddedSchema],
    totalProductsAddedAmount: { type: Number, default: 0 },
    
    // Cash with Denominations
    cashCollection: {
      denominations: [denominationSchema],
      coins: { type: Number, default: 0 },
      totalCash: { type: Number, default: 0 },
      collectedAt: { type: Date, default: Date.now }
    },
    
    // Cheque Amount Only (Simplified)
    chequeAmount: { type: Number, default: 0 },
    chequeAddedAt: { type: Date, default: Date.now },
    
    // Credit Amount Only (Simplified)
    creditAmount: { type: Number, default: 0 },
    creditAddedAt: { type: Date, default: Date.now },
    
    // Online
    onlineCollection: {
      amount: { type: Number, default: 0 },
      transactionId: String,
      paymentMethod: String,
      collectedAt: { type: Date, default: Date.now }
    },
    
    // Totals
    totalCollected: { type: Number, default: 0 },
    variance: { type: Number, default: 0 },
    notes: String,
    submittedAt: { type: Date, default: Date.now }
  },
  
  // ========== MANUAL PRODUCTS COLLECTION ==========
  manualProductsCollection: {
    expectedAmount: { type: Number, default: 0 },
    
    // Products delivered (from driver load manual products)
    productsDelivered: [{
      productId: mongoose.Schema.Types.ObjectId,
      productCode: String,
      productName: String,
      partyName: String,
      partyPhone: String,
      partyType: String,
      quantity: Number,
      price: Number,
      total: Number,
      deliveryStatus: {
        type: String,
        enum: ['Pending', 'Delivered', 'Partial', 'Returned'],
        default: 'Pending'
      },
      deliveredQty: { type: Number, default: 0 },
      returnedQty: { type: Number, default: 0 },
      deliveredAt: Date,
      addedAt: { type: Date, default: Date.now }
    }],
    
    // Bill Cancelled Items
    billCancelItems: [billCancelItemSchema],
    totalBillCancelAmount: { type: Number, default: 0 },
    
    // Products Added
    productsAdded: [productAddedSchema],
    totalProductsAddedAmount: { type: Number, default: 0 },
    
    // Cash with Denominations
    cashCollection: {
      denominations: [denominationSchema],
      coins: { type: Number, default: 0 },
      totalCash: { type: Number, default: 0 },
      collectedAt: { type: Date, default: Date.now }
    },
    
    // Cheque Amount Only (Simplified)
    chequeAmount: { type: Number, default: 0 },
    chequeAddedAt: { type: Date, default: Date.now },
    
    // Credit Amount Only (Simplified)
    creditAmount: { type: Number, default: 0 },
    creditAddedAt: { type: Date, default: Date.now },
    
    // Online
    onlineCollection: {
      amount: { type: Number, default: 0 },
      transactionId: String,
      paymentMethod: String,
      collectedAt: { type: Date, default: Date.now }
    },
    
    // Totals
    totalCollected: { type: Number, default: 0 },
    variance: { type: Number, default: 0 },
    notes: String,
    submittedAt: { type: Date, default: Date.now }
  },
  
  // ========== COUNTER SALES COLLECTION ==========
  counterSalesCollection: {
    // Array of individual counter sale order collections
    orders: [counterSaleCollectionSchema],
    
    // Aggregate totals for all counter sales
    totalExpected: { type: Number, default: 0 },
    totalBillCancelAmount: { type: Number, default: 0 },
    totalProductsAddedAmount: { type: Number, default: 0 },
    totalCashCollected: { type: Number, default: 0 },
    totalChequeCollected: { type: Number, default: 0 },
    totalCreditGiven: { type: Number, default: 0 },
    totalOnlineCollected: { type: Number, default: 0 },
    totalCollected: { type: Number, default: 0 },
    totalVariance: { type: Number, default: 0 },
    
    // Bill Cancel Items at counter level (for admin edits)
    billCancelItems: [billCancelItemSchema],
    
    notes: String,
    submittedAt: { type: Date, default: Date.now }
  },
  
  // ========== COMMON COLLECTION (Shared Fields Across All Dispatch Types) ==========
  commonCollection: {
    // Multiple Expenses with Categories (NEW)
    expenses: [driverExpenseItemSchema],
    totalExpenseAmount: { type: Number, default: 0, min: 0 },
    
    // Legacy Daily Expense (for backward compatibility)
    dailyExpenseAmount: { type: Number, default: 0, min: 0 },
    expenseNotes: String,
    
    // Empty Bottles/RGB — negative allowed (driver returning excess crates)
    emptyBottlesReceived: { type: Number, default: 0 },
    fullCratesReturned: { type: Number, default: 0, min: 0 },
    emptyCratesReturned: { type: Number, default: 0, min: 0 },
    bottlesNotes: String,
    
    // Credit Amount Received (from previous credits)
    creditReceivedCash: { type: Number, default: 0, min: 0 },
    creditReceivedCheque: { type: Number, default: 0, min: 0 },
    totalCreditReceived: { type: Number, default: 0, min: 0 },
    // Credit Received Cash Denominations
    creditReceivedCashDenominations: [denominationSchema],
    creditReceivedCashCoins: { type: Number, default: 0 },
    creditReceivedAt: { type: Date, default: Date.now },
    
    // Bounce Amount Received (bounced cheque recovery)
    bounceReceivedCash: { type: Number, default: 0, min: 0 },
    bounceReceivedCheque: { type: Number, default: 0, min: 0 },
    totalBounceReceived: { type: Number, default: 0, min: 0 },
    // Bounce Received Cash Denominations
    bounceReceivedCashDenominations: [denominationSchema],
    bounceReceivedCashCoins: { type: Number, default: 0 },
    bounceReceivedAt: { type: Date, default: Date.now },
    
    // Counter Sales Collection
    counterSalesCash: { type: Number, default: 0, min: 0 },
    counterSalesCheque: { type: Number, default: 0, min: 0 },
    totalCounterSales: { type: Number, default: 0, min: 0 },
    
    // Combined Cash Denominations (Credit + Bounce together)
    combinedCashDenominations: [denominationSchema],
    combinedCashCoins: { type: Number, default: 0 },
    combinedCashTotal: { type: Number, default: 0 },
    
    // Daily Expense timestamp
    expenseAddedAt: { type: Date, default: Date.now },
    
    // Empty Bottles timestamp
    bottlesAddedAt: { type: Date, default: Date.now },
    
    notes: String,
    submittedAt: { type: Date, default: Date.now }
  },
  
  // ========== COMBINED COLLECTION (All Types Mixed - For Flexibility) ==========
  combinedCollection: {
    // All Bill Cancel Items (from all dispatch types)
    billCancelItems: [billCancelItemSchema],
    totalBillCancelAmount: { type: Number, default: 0, min: 0 },
    
    // All Products Added (from all dispatch types)
    productsAdded: [productAddedSchema],
    totalProductsAddedAmount: { type: Number, default: 0, min: 0 },
    
    // Combined Cash (all denominations from all dispatch types)
    cashCollection: {
      denominations: [denominationSchema],
      coins: { type: Number, default: 0 },
      totalCash: { type: Number, default: 0 },
      collectedAt: { type: Date, default: Date.now }
    },
    
    // Combined Cheque Amount
    totalChequeAmount: { type: Number, default: 0, min: 0 },
    chequeAddedAt: { type: Date, default: Date.now },
    
    // Combined Credit Amount
    totalCreditAmount: { type: Number, default: 0, min: 0 },
    creditAddedAt: { type: Date, default: Date.now },
    
    // Combined Online
    onlineAmount: { type: Number, default: 0, min: 0 },
    onlineAddedAt: { type: Date, default: Date.now },
    
    // Expected and Collected Totals
    totalExpected: { type: Number, default: 0, min: 0 },
    totalCollected: { type: Number, default: 0, min: 0 },
    variance: { type: Number, default: 0 },
    
    // Source tracking
    sources: {
      picklistAmount: { type: Number, default: 0 },
      manualProductsAmount: { type: Number, default: 0 },
      counterSalesAmount: { type: Number, default: 0 }
    },
    
    notes: String,
    submittedAt: { type: Date, default: Date.now }
  },
  
  // ========== CREDIT RECEIVED (Previous Credits) ==========
  creditReceived: {
    cashReceived: { type: Number, default: 0 },
    chequeReceived: { type: Number, default: 0 },
    cheques: [chequeSchema],
    totalReceived: { type: Number, default: 0 },
    receivedAt: { type: Date, default: Date.now }
  },
  
  // ========== BOUNCE RECEIVED (Bounced Cheque Recovery) ==========
  bounceReceived: {
    cashReceived: { type: Number, default: 0 },
    chequeReceived: { type: Number, default: 0 },
    cheques: [chequeSchema],
    originalBounceDetails: {
      chequeNumber: String,
      originalAmount: Number,
      bounceDate: Date,
      bounceReason: String
    },
    totalReceived: { type: Number, default: 0 },
    receivedAt: { type: Date, default: Date.now }
  },
  
  // ========== EMPTY BOTTLES/RGB ==========
  emptyBottlesCollection: {
    bottlesCount: { type: Number, default: 0 },
    fullCratesReturned: { type: Number, default: 0 },
    emptyCratesReturned: { type: Number, default: 0 },
    notes: String,
    collectedAt: { type: Date, default: Date.now }
  },
  
  // ========== DAILY EXPENSE ==========
  dailyExpense: {
    amount: { type: Number, default: 0 },
    expenseType: String,
    notes: String,
    addedAt: { type: Date, default: Date.now }
  },
  
  // ========== GRAND TOTALS ==========
  grandTotals: {
    totalExpected: { type: Number, default: 0 },
    totalBillCancelled: { type: Number, default: 0 },
    totalProductsAdded: { type: Number, default: 0 },
    totalCashCollected: { type: Number, default: 0 },
    totalChequeCollected: { type: Number, default: 0 },
    totalCreditGiven: { type: Number, default: 0 },
    totalOnlineCollected: { type: Number, default: 0 },
    totalCreditReceived: { type: Number, default: 0 },
    totalBounceReceived: { type: Number, default: 0 },
    totalCounterSalesCollected: { type: Number, default: 0 },
    totalCollected: { type: Number, default: 0 },
    variance: { type: Number, default: 0 },
    cumulativeVariance: { type: Number, default: 0 }
  },
  
  // Previous day variance carry forward
  previousVariance: { type: Number, default: 0 },
  
  // ========== LEGACY FIELDS (for backward compatibility) ==========
  denominations: [denominationSchema],
  coins: { type: Number, default: 0 },
  totalCashCollected: { type: Number, default: 0 },
  totalChequeReceived: { type: Number, default: 0 },
  chequeNumber: String,
  bankName: String,
  chequeDate: Date,
  totalOnlineReceived: { type: Number, default: 0 },
  totalCreditGiven: { type: Number, default: 0 },
  creditCustomerName: String,
  creditNotes: String,
  totalReceived: { type: Number, default: 0 },
  expectedCash: { type: Number, default: 0 },
  variance: { type: Number, default: 0 },
  cumulativeVariance: { type: Number, default: 0 },
  
  // Legacy credit/bounce fields
  creditReceivedCash: { type: Number, default: 0 },
  creditReceivedCheque: { type: Number, default: 0 },
  bounceReceivedCash: { type: Number, default: 0 },
  bounceReceivedCheque: { type: Number, default: 0 },
  counterSalesCash: { type: Number, default: 0 },
  counterSalesCheque: { type: Number, default: 0 },
  bounceChequeNumber: String,
  bounceDate: Date,
  bounceReason: String,
  emptyBottlesReceived: { type: Number, default: 0 },
  bottlesNotes: String,
  returnedFullCrates: { type: Number, default: 0 },
  returnedEmptyCrates: { type: Number, default: 0 },
  
  // Legacy bill cancel
  billCancelItems: [billCancelItemSchema],
  totalBillCancelAmount: { type: Number, default: 0 },
  
  // Legacy expense
  dailyExpenseAmount: { type: Number, default: 0 },
  expenseNotes: String,
  
  // ========== CREDIT PAYMENTS RECEIVED ==========
  // Tracks cash payments received for credit recovery (from Credit Management)
  creditPayments: [{
    invoiceNumber: String,
    customerName: String,
    customerType: { type: String, enum: ['Retailer', 'Wholesaler', 'Other', 'Counter Sale'] },
    amount: { type: Number, min: 0 },
    denominations: [denominationSchema],
    coins: { type: Number, default: 0 },
    paymentDate: { type: Date, default: Date.now },
    description: String
  }],
  
  // Flag to identify credit payment collections (from Credit Management)
  // These should NOT appear in Driver Collections page
  isCreditPaymentCollection: { type: Boolean, default: false },
  
  // Legacy allocations (for backward compatibility)
  cashAllocations: [{
    shopId: { type: mongoose.Schema.Types.ObjectId, default: null },
    shopName: String,
    shopType: { type: String, enum: ['Retailer', 'Wholesaler', 'Other'] },
    shopPhone: String,
    amount: { type: Number, min: 0 },
    remarks: String,
    denominations: [denominationSchema],
    coins: { type: Number, default: 0 },
    billReference: {
      type: { type: String, enum: ['Picklist', 'Manual', 'Counter'] },
      section: { type: String, enum: ['picklist', 'manualProducts', 'counterSales'] },
      billNumber: String,
      dispatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispatch' }
    }
  }],
  chequeAllocations: [{
    shopId: { type: mongoose.Schema.Types.ObjectId, default: null },
    shopName: String,
    shopType: { type: String, enum: ['Retailer', 'Wholesaler', 'Other'] },
    shopPhone: String,
    chequeNumber: String,
    chequeDate: Date,
    bankName: String,
    amount: { type: Number, min: 0 },
    status: { type: String, enum: ['Pending', 'Cleared', 'Bounced'], default: 'Pending' },
    remarks: String,
    billReference: {
      type: { type: String, enum: ['Picklist', 'Manual', 'Counter'] },
      section: { type: String, enum: ['picklist', 'manualProducts', 'counterSales'] },
      billNumber: String,
      dispatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispatch' }
    }
  }],
  creditAllocations: [{
    shopId: { type: mongoose.Schema.Types.ObjectId, default: null },
    shopName: String,
    shopType: { type: String, enum: ['Retailer', 'Wholesaler', 'Other'] },
    shopPhone: String,
    isPremium: { type: Boolean, default: false },
    creditAmount: { type: Number, min: 0 },
    receivedAmount: { type: Number, min: 0, default: 0 },
    invoiceNumber: String, // Invoice number for this credit
    mgr: String, // Manager/Route name
    driverName: String,
    remarks: String,
    billReference: {
      type: { type: String, enum: ['Picklist', 'Manual', 'Counter'] },
      section: { type: String, enum: ['picklist', 'manualProducts', 'counterSales'] },
      billNumber: String,
      dispatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispatch' }
    }
  }],
  
  // Previous credits (from earlier days)
  previousCredits: [{
    shopId: { type: mongoose.Schema.Types.ObjectId, default: null },
    shopName: String,
    shopType: { type: String, enum: ['Retailer', 'Wholesaler', 'Other'] },
    shopPhone: String,
    creditAmount: { type: Number, min: 0 },
    creditDate: Date,
    remarks: String,
    billReference: {
      type: { type: String, enum: ['Picklist', 'Manual', 'Counter'] },
      section: { type: String, enum: ['picklist', 'manualProducts', 'counterSales'] },
      billNumber: String,
      dispatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispatch' },
      collectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'CashCollection' }
    }
  }],
  
  // Credit received allocations (credit recovered today)
  creditReceivedAllocations: [{
    shopId: { type: mongoose.Schema.Types.ObjectId, default: null },
    shopName: String,
    shopType: { type: String, enum: ['Retailer', 'Wholesaler', 'Other'] },
    shopPhone: String,
    cashAmount: { type: Number, min: 0, default: 0 },
    chequeAmount: { type: Number, min: 0, default: 0 },
    chequeNumber: String,
    chequeDate: Date,
    bankName: String,
    invoiceNumber: String, // Invoice number for this credit recovery
    previousCreditAmount: { type: Number, min: 0 },
    remarks: String,
    billReference: {
      type: { type: String, enum: ['Picklist', 'Manual', 'Counter'] },
      section: { type: String, enum: ['picklist', 'manualProducts', 'counterSales'] },
      billNumber: String,
      dispatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispatch' },
      collectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'CashCollection' }
    }
  }],
  
  // Bounce received allocations (bounce recovered today)
  bounceReceivedAllocations: [{
    shopId: { type: mongoose.Schema.Types.ObjectId, default: null },
    shopName: String,
    shopType: { type: String, enum: ['Retailer', 'Wholesaler', 'Other'] },
    shopPhone: String,
    cashAmount: { type: Number, min: 0, default: 0 },
    chequeAmount: { type: Number, min: 0, default: 0 },
    chequeNumber: String,
    chequeDate: Date,
    bankName: String,
    previousBounceAmount: { type: Number, min: 0 },
    previousBounceDate: Date,
    previousChequeNumber: String,
    remarks: String,
    // Additional fields used by frontend for display after reload
    bouncedChequeId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChequeManagement' },
    bouncedChequeNumber: String,
    customerName: String,
    originalAmount: { type: Number, min: 0, default: 0 },
    originalBankName: String,
    totalAmount: { type: Number, min: 0, default: 0 },
    outstandingBefore: { type: Number, min: 0, default: 0 },
    outstandingAfter: { type: Number, min: 0, default: 0 },
    recoveryMethod: { type: String, enum: ['Cash', 'Cheque', 'Both', null] },
    recoveryBankName: String,
    status: { type: String, default: 'Pending' },
    recoveryData: { type: mongoose.Schema.Types.Mixed },
    billReference: {
      type: { type: String, enum: ['Picklist', 'Manual', 'Counter'] },
      section: { type: String, enum: ['picklist', 'manualProducts', 'counterSales'] },
      billNumber: String,
      dispatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispatch' },
      collectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'CashCollection' }
    }
  }],
  
  // Bill cancelled allocations (Counter Sales partial cancellation)
  billCancelledAllocations: [{
    counterSaleOrderId: { type: String },
    orderNumber: { type: String },
    customerName: { type: String },
    customerPhone: { type: String },
    originalAmount: { type: Number, min: 0, default: 0 },
    cancelledAmount: { type: Number, min: 0, default: 0 },
    remarks: { type: String },
    cancelledAt: { type: Date, default: Date.now },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  }],
  
  // General notes
  notes: {
    type: String,
    maxlength: 1000
  },
  
  // ========== STATUS & VERIFICATION ==========
  status: {
    type: String,
    enum: ['Draft', 'Submitted', 'Verified', 'Reconciled', 'Disputed'],
    default: 'Submitted'
    // Note: Using compound index with collectionDate instead of standalone index
  },
  
  // Bill Cancel Stock Processing Flag
  // When true, bill cancel items have been added back to inventory
  // Prevents double-processing on multiple saves
  billCancelStockProcessed: {
    type: Boolean,
    default: false
  },
  
  // CRT Stock Processing Flag
  // When true, empty bottles have been added to CRT product stock
  // Prevents double-processing on multiple settlement saves
  crtStockProcessed: {
    type: Boolean,
    default: false
  },

  // CRT Stock Applied Qty
  // Stores the last quantity applied to CRT stock so unlock/edit can apply only the delta
  crtStockAppliedQty: {
    type: Number,
    default: 0
  },
  
  // Counter Sale Bill Cancel Processing Flag
  // When true, counter sale orders and credit ledger have been updated
  // Prevents double-processing on multiple saves
  counterSaleBillCancelProcessed: {
    type: Boolean,
    default: false
  },
  
  // Crate Bill Cancel Processing Flag  
  // When true, crate bill cancels have been extracted for RGB adjustment
  // Prevents double-processing on multiple saves
  crateBillCancelProcessed: {
    type: Boolean,
    default: false
  },
  
  // Crate Bill Cancel Count
  // Stores total quantity of crates cancelled (for RGB reconciliation adjustment)
  crateBillCancelCount: {
    type: Number,
    default: 0
  },

  // EPC Stock Applied Qty
  // Tracks the signed total quantity of EPC bill-cancel items last applied to EPC product floor stock.
  // Used so that unlock+edit+re-settle computes only the delta, not the full amount again.
  epcStockAppliedQty: {
    type: Number,
    default: 0
  },

  // RGB Bottle Stock Applied Qty
  // Same delta-tracking for "RGB Bottels" product floor stock.
  rgbBottleStockAppliedQty: {
    type: Number,
    default: 0
  },

  // Segregation tracking
  segregationStatus: {
    type: String,
    enum: ['Pending', 'Partially Segregated', 'Fully Segregated'],
    default: 'Pending'
  },
  segregatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  segregatedAt: Date,
  
  // Verification
  verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  verifiedAt: Date,
  verificationNotes: String,
  
  // Reconciliation
  reconciledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reconciledAt: Date,
  reconciliationNotes: String,
  
  // Cancellation
  isCancelled: { type: Boolean, default: false },
  cancelledAt: Date,
  cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  cancellationReason: String,
  cancelledAmount: { type: Number, default: 0 },
  
  // ========== NEW: DIFF AMOUNT CALCULATION (SEPARATE FOR EACH SECTION) ==========
  expectedCollection: {
    type: Number,
    default: 0
  },
  diffAmount: {
    type: Number,
    default: 0
  },
  
  // PICKLIST CALCULATIONS (Separate)
  picklistCalculation: {
    expected: { type: Number, default: 0 },
    cash: { type: Number, default: 0 },
    cheque: { type: Number, default: 0 },
    credit: { type: Number, default: 0 },
    billCancel: { type: Number, default: 0 },
    dailyExpense: { type: Number, default: 0 },
    totalAccountedFor: { type: Number, default: 0 },
    variance: { type: Number, default: 0 }
  },
  
  // COUNTER SALE CALCULATIONS (Separate)
  counterCalculation: {
    expected: { type: Number, default: 0 },
    cash: { type: Number, default: 0 },
    cheque: { type: Number, default: 0 },
    credit: { type: Number, default: 0 },
    billCancel: { type: Number, default: 0 },
    dailyExpense: { type: Number, default: 0 },
    totalAccountedFor: { type: Number, default: 0 },
    variance: { type: Number, default: 0 }
  },
  
  // MANUAL PRODUCTS CALCULATIONS (Separate)
  manualCalculation: {
    expected: { type: Number, default: 0 },
    cash: { type: Number, default: 0 },
    cheque: { type: Number, default: 0 },
    credit: { type: Number, default: 0 },
    billCancel: { type: Number, default: 0 },
    dailyExpense: { type: Number, default: 0 },
    totalAccountedFor: { type: Number, default: 0 },
    variance: { type: Number, default: 0 }
  },
  
  // COMMON COLLECTION CALCULATIONS (Separate)
  commonCalculation: {
    expected: { type: Number, default: 0 },
    cash: { type: Number, default: 0 },
    cheque: { type: Number, default: 0 },
    credit: { type: Number, default: 0 },
    creditReceived: { type: Number, default: 0 },
    bounceReceived: { type: Number, default: 0 },
    dailyExpense: { type: Number, default: 0 },
    totalAccountedFor: { type: Number, default: 0 },
    variance: { type: Number, default: 0 }
  },
  
  // LEGACY - For backward compatibility
  calculationDetails: {
    expectedCollection: { type: Number, default: 0 },
    totalCash: { type: Number, default: 0 },
    totalCheque: { type: Number, default: 0 },
    totalCredit: { type: Number, default: 0 },
    billCancelAmount: { type: Number, default: 0 },
    dailyExpense: { type: Number, default: 0 },
    diffAmount: { type: Number, default: 0 }
  },
  
  // ========== NEW: RGB BOTTLE TRACKING ==========
  rgbCalculation: {
    totalRGBLoaded: { type: Number, default: 0 },      // loQty of RGB items
    sellQty: { type: Number, default: 0 },             // Total sold
    actualReturn: { type: Number, default: 0 },        // Driver returned count (= sellQty)
    expectedReturn: { type: Number, default: 0 },      // = sellQty
    emptyField: { type: Number, default: 0 },          // = totalRGBLoaded - sellQty
    shortMore: { type: Number, default: 0 },           // = totalRGBLoaded - (actualReturn + emptyField)
    dayWiseShort: { type: Number, default: 0 },        // This day's shortage
    cumulativeShort: { type: Number, default: 0 }      // Running total
  },

  // Manual override for Sales (Qty) used in settlement edit mode
  salesQtyOverrides: {
    picklistSold: { type: Number, default: null },
    picklistBillCancel: { type: Number, default: null },
    counterSold: { type: Number, default: null },
    counterBillCancel: { type: Number, default: null },
    totalNet: { type: Number, default: null },
    updatedAt: { type: Date, default: null }
  },
  
  // ========== TRANSACTION HISTORY (Audit Trail) ==========
  transactionHistory: [{
    action: {
      type: String,
      enum: ['Created', 'Bifurcated', 'Updated', 'Verified', 'Reconciled', 'Cancelled'],
      required: true
    },
    timestamp: {
      type: Date,
      default: Date.now
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    userName: String,
    userRole: String,
    changes: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    remarks: String,
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  }]
  
}, {
  timestamps: true // Auto adds createdAt and updatedAt
});

// ========== PRE-SAVE MIDDLEWARE ==========
cashCollectionSchema.pre('save', async function(next) {
  // Calculate picklist collection totals
  // SKIP recalculation if skipPicklistRecalculation flag is set - admin has directly edited the totals
  if (this.picklistCollection && !this.skipPicklistRecalculation) {
    const pc = this.picklistCollection;
    pc.totalBillCancelAmount = (pc.billCancelItems || []).reduce((sum, item) => sum + (item.total || 0), 0);
    pc.totalProductsAddedAmount = (pc.productsAdded || []).reduce((sum, item) => sum + (item.total || 0), 0);
    
    if (pc.cashCollection) {
      const denomTotal = (pc.cashCollection.denominations || []).reduce((sum, d) => {
        d.totalValue = d.noteValue * d.noteCount;
        return sum + d.totalValue;
      }, 0);
      pc.cashCollection.totalCash = denomTotal + (pc.cashCollection.coins || 0);
    }
    
    // Now using simplified chequeAmount and creditAmount
    pc.totalCollected = (pc.cashCollection?.totalCash || 0) + 
                        (pc.chequeAmount || 0) + 
                        (pc.onlineCollection?.amount || 0);
    
    const adjustedExpected = (pc.expectedAmount || 0) - pc.totalBillCancelAmount + pc.totalProductsAddedAmount;
    pc.variance = pc.totalCollected + (pc.creditAmount || 0) - adjustedExpected;
  }
  
  // Calculate manual products collection totals
  if (this.manualProductsCollection) {
    const mc = this.manualProductsCollection;
    mc.totalBillCancelAmount = (mc.billCancelItems || []).reduce((sum, item) => sum + (item.total || 0), 0);
    mc.totalProductsAddedAmount = (mc.productsAdded || []).reduce((sum, item) => sum + (item.total || 0), 0);
    
    if (mc.cashCollection) {
      const denomTotal = (mc.cashCollection.denominations || []).reduce((sum, d) => {
        d.totalValue = d.noteValue * d.noteCount;
        return sum + d.totalValue;
      }, 0);
      mc.cashCollection.totalCash = denomTotal + (mc.cashCollection.coins || 0);
    }
    
    // Now using simplified chequeAmount and creditAmount
    mc.totalCollected = (mc.cashCollection?.totalCash || 0) + 
                        (mc.chequeAmount || 0) + 
                        (mc.onlineCollection?.amount || 0);
    
    const adjustedExpected = (mc.expectedAmount || 0) - mc.totalBillCancelAmount + mc.totalProductsAddedAmount;
    mc.variance = mc.totalCollected + (mc.creditAmount || 0) - adjustedExpected;
  }
  
  // Calculate counter sales collection totals
  // SKIP aggregation if adminEditedCounterSales flag is set - admin has directly edited the totals
  if (this.counterSalesCollection && this.counterSalesCollection.orders && !this.skipCounterSalesRecalculation) {
    const csc = this.counterSalesCollection;
    
    // Calculate each order's totals
    for (const order of csc.orders) {
      order.totalBillCancelAmount = (order.billCancelItems || []).reduce((sum, item) => sum + (item.total || 0), 0);
      order.totalProductsAddedAmount = (order.productsAdded || []).reduce((sum, item) => sum + (item.total || 0), 0);
      
      if (order.cashCollection) {
        const denomTotal = (order.cashCollection.denominations || []).reduce((sum, d) => {
          d.totalValue = d.noteValue * d.noteCount;
          return sum + d.totalValue;
        }, 0);
        order.cashCollection.totalCash = denomTotal + (order.cashCollection.coins || 0);
      }
      
      // Now using simplified chequeAmount and creditAmount
      order.totalCollected = (order.cashCollection?.totalCash || 0) + 
                            (order.chequeAmount || 0) + 
                            (order.onlineCollection?.amount || 0);
      
      const adjustedExpected = (order.expectedAmount || 0) - order.totalBillCancelAmount + order.totalProductsAddedAmount;
      order.variance = order.totalCollected + (order.creditAmount || 0) - adjustedExpected;
    }
    
    // Aggregate counter sales totals
    csc.totalExpected = csc.orders.reduce((sum, o) => sum + (o.expectedAmount || 0), 0);
    csc.totalBillCancelAmount = csc.orders.reduce((sum, o) => sum + (o.totalBillCancelAmount || 0), 0);
    csc.totalProductsAddedAmount = csc.orders.reduce((sum, o) => sum + (o.totalProductsAddedAmount || 0), 0);
    csc.totalCashCollected = csc.orders.reduce((sum, o) => sum + (o.cashCollection?.totalCash || 0), 0);
    csc.totalChequeCollected = csc.orders.reduce((sum, o) => sum + (o.chequeAmount || 0), 0);
    csc.totalCreditGiven = csc.orders.reduce((sum, o) => sum + (o.creditAmount || 0), 0);
    csc.totalOnlineCollected = csc.orders.reduce((sum, o) => sum + (o.onlineCollection?.amount || 0), 0);
    csc.totalCollected = csc.orders.reduce((sum, o) => sum + (o.totalCollected || 0), 0);
    csc.totalVariance = csc.orders.reduce((sum, o) => sum + (o.variance || 0), 0);
  }
  
  // Calculate common collection totals (only if not already set by driver)
  if (this.commonCollection) {
    const cc = this.commonCollection;
    // Only calculate if both cash/cheque are provided and total is not already set
    // Driver now sends totalCreditReceived directly, admin bifurcates into cash/cheque later
    if ((cc.creditReceivedCash > 0 || cc.creditReceivedCheque > 0) && !cc.totalCreditReceived) {
      cc.totalCreditReceived = (cc.creditReceivedCash || 0) + (cc.creditReceivedCheque || 0);
    }
    if ((cc.bounceReceivedCash > 0 || cc.bounceReceivedCheque > 0) && !cc.totalBounceReceived) {
      cc.totalBounceReceived = (cc.bounceReceivedCash || 0) + (cc.bounceReceivedCheque || 0);
    }
  }
  
  // Calculate combined collection totals
  if (this.combinedCollection) {
    const cb = this.combinedCollection;
    cb.totalBillCancelAmount = (cb.billCancelItems || []).reduce((sum, item) => sum + (item.total || 0), 0);
    cb.totalProductsAddedAmount = (cb.productsAdded || []).reduce((sum, item) => sum + (item.total || 0), 0);
    
    if (cb.cashCollection) {
      const denomTotal = (cb.cashCollection.denominations || []).reduce((sum, d) => {
        d.totalValue = d.noteValue * d.noteCount;
        return sum + d.totalValue;
      }, 0);
      cb.cashCollection.totalCash = denomTotal + (cb.cashCollection.coins || 0);
    }
    
    cb.totalCollected = (cb.cashCollection?.totalCash || 0) + 
                        (cb.totalChequeAmount || 0) + 
                        (cb.onlineAmount || 0);
    
    const adjustedExpected = (cb.totalExpected || 0) - cb.totalBillCancelAmount + cb.totalProductsAddedAmount;
    cb.variance = cb.totalCollected + (cb.totalCreditAmount || 0) - adjustedExpected;
    
    // Set sources from separate collections
    cb.sources = {
      picklistAmount: this.picklistCollection?.totalCollected || 0,
      manualProductsAmount: this.manualProductsCollection?.totalCollected || 0,
      counterSalesAmount: this.counterSalesCollection?.totalCollected || 0
    };
  }
  
  // Calculate credit/bounce received totals (legacy)
  if (this.creditReceived) {
    this.creditReceived.totalReceived = (this.creditReceived.cashReceived || 0) + 
                                         (this.creditReceived.chequeReceived || 0);
  }
  
  if (this.bounceReceived) {
    this.bounceReceived.totalReceived = (this.bounceReceived.cashReceived || 0) + 
                                         (this.bounceReceived.chequeReceived || 0);
  }
  
  // Calculate grand totals (using simplified cheque/credit amounts)
  // ✅ Helper to calculate cash from denominations
  const calculateCashFromDenominations = (denominationArray) => {
    if (!denominationArray || denominationArray.length === 0) return 0;
    return denominationArray.reduce((sum, d) => sum + (d.totalValue || 0), 0);
  };

  this.grandTotals = {
    totalExpected: (this.picklistCollection?.expectedAmount || 0) + 
                   (this.manualProductsCollection?.expectedAmount || 0) + 
                   (this.counterSalesCollection?.totalExpected || 0),
    // ✅ FIXED: Exclude counter sales bill cancellations - they are separate section
    totalBillCancelled: (this.picklistCollection?.totalBillCancelAmount || 0) + 
                        (this.manualProductsCollection?.totalBillCancelAmount || 0),
    totalProductsAdded: (this.picklistCollection?.totalProductsAddedAmount || 0) + 
                        (this.manualProductsCollection?.totalProductsAddedAmount || 0) + 
                        (this.counterSalesCollection?.totalProductsAddedAmount || 0),
    // ✅ FIXED: Read cash from nested cashCollection, with fallback to ROOT-LEVEL denominations
    totalCashCollected: (
      (this.picklistCollection?.cashCollection?.totalCash || 0) + 
      (this.manualProductsCollection?.cashCollection?.totalCash || 0) + 
      ((this.counterSalesCollection?.totalCashCollected) || (this.counterSalesCollection?.cashCollection?.totalCash) || 0) +
      // ✅ NEW: If ALL nested structures are empty, use root-level denominations ONCE
      (
        (this.picklistCollection?.cashCollection?.totalCash === 0 && this.picklistCollection?.cashCollection?.denominations?.length === 0) &&
        (this.manualProductsCollection?.cashCollection?.totalCash === 0 && this.manualProductsCollection?.cashCollection?.denominations?.length === 0) &&
        ((this.counterSalesCollection?.totalCashCollected === 0 || !this.counterSalesCollection?.totalCashCollected))
        ? calculateCashFromDenominations(this.denominations) 
        : 0
      )
    ),
    totalChequeCollected: (this.picklistCollection?.chequeAmount || 0) + 
                          (this.manualProductsCollection?.chequeAmount || 0) + 
                          (this.counterSalesCollection?.totalChequeCollected || 0),
    totalCreditGiven: (this.picklistCollection?.creditAmount || 0) + 
                      (this.manualProductsCollection?.creditAmount || 0) + 
                      (this.counterSalesCollection?.totalCreditGiven || 0),
    totalOnlineCollected: (this.picklistCollection?.onlineCollection?.amount || 0) + 
                          (this.manualProductsCollection?.onlineCollection?.amount || 0) + 
                          (this.counterSalesCollection?.totalOnlineCollected || 0),
    totalCreditReceived: this.commonCollection?.totalCreditReceived || this.creditReceived?.totalReceived || 0,
    totalBounceReceived: this.commonCollection?.totalBounceReceived || this.bounceReceived?.totalReceived || 0,
    totalDailyExpense: this.commonCollection?.dailyExpenseAmount || this.dailyExpense?.amount || 0,
    totalEmptyBottles: this.commonCollection?.emptyBottlesReceived || this.emptyBottlesCollection?.bottlesCount || 0,
    totalCollected: 0,
    variance: 0,
    cumulativeVariance: 0
  };
  
  // Counter sales cash/cheque from Common tab
  const counterSalesCashAmt = this.commonCollection?.counterSalesCash || this.counterSalesCash || 0;
  const counterSalesChequeAmt = this.commonCollection?.counterSalesCheque || this.counterSalesCheque || 0;
  const totalCounterSalesCommon = counterSalesCashAmt + counterSalesChequeAmt;

  this.grandTotals.totalCollected = this.grandTotals.totalCashCollected + 
                                     this.grandTotals.totalChequeCollected + 
                                     this.grandTotals.totalOnlineCollected + 
                                     this.grandTotals.totalCreditReceived + 
                                     this.grandTotals.totalBounceReceived +
                                     totalCounterSalesCommon;
  
  const adjustedTotalExpected = this.grandTotals.totalExpected - 
                                 this.grandTotals.totalBillCancelled + 
                                 this.grandTotals.totalProductsAdded;
  
  this.grandTotals.variance = this.grandTotals.totalCollected + 
                               this.grandTotals.totalCreditGiven - 
                               adjustedTotalExpected;
  
  this.grandTotals.cumulativeVariance = (this.previousVariance || 0) + this.grandTotals.variance;
  
  // Update legacy fields for backward compatibility
  this.totalCashCollected = this.grandTotals.totalCashCollected;
  this.totalChequeReceived = this.grandTotals.totalChequeCollected;
  this.totalOnlineReceived = this.grandTotals.totalOnlineCollected;
  this.totalCreditGiven = this.grandTotals.totalCreditGiven;
  this.totalReceived = this.grandTotals.totalCollected;
  this.expectedCash = this.grandTotals.totalExpected;
  this.variance = this.grandTotals.variance;
  this.cumulativeVariance = this.grandTotals.cumulativeVariance;
  this.totalBillCancelAmount = this.grandTotals.totalBillCancelled;
  
  // Use commonCollection if available, otherwise fallback to legacy fields
  this.creditReceivedCash = this.commonCollection?.creditReceivedCash || this.creditReceived?.cashReceived || 0;
  this.creditReceivedCheque = this.commonCollection?.creditReceivedCheque || this.creditReceived?.chequeReceived || 0;
  this.bounceReceivedCash = this.commonCollection?.bounceReceivedCash || this.bounceReceived?.cashReceived || 0;
  this.bounceReceivedCheque = this.commonCollection?.bounceReceivedCheque || this.bounceReceived?.chequeReceived || 0;
  // Use ?? (nullish) not || (logical) — allows negative values like -10 (driver excess crates) to pass through.
  // Priority: commonCollection → emptyBottlesCollection → already-set root value (from constructor) → 0
  this.emptyBottlesReceived = this.commonCollection?.emptyBottlesReceived
    ?? this.emptyBottlesCollection?.bottlesCount
    ?? this.emptyBottlesReceived
    ?? 0;
  this.dailyExpenseAmount = this.commonCollection?.dailyExpenseAmount || this.dailyExpense?.amount || 0;
  this.expenseNotes = this.commonCollection?.expenseNotes || this.dailyExpense?.notes || '';
  
  next();
});

// ========== INDEXES ==========
// Note: driverId, driverLoadId, pickListId, collectionDate already have index: true in schema
// Only add compound indexes and non-duplicate indexes
cashCollectionSchema.index({ driverId: 1, collectionDate: -1 }); // Compound for driver history
cashCollectionSchema.index({ status: 1, collectionDate: -1 }); // Status filtering by date
cashCollectionSchema.index({ segregationStatus: 1, collectionDate: -1 }); // Settlement/month reports
cashCollectionSchema.index({ segregationStatus: 1, driverId: 1, collectionDate: -1 }); // Driver cumulative/month reports
cashCollectionSchema.index({ collectionDate: -1 }); // Standalone date range queries (analytics)
cashCollectionSchema.index({ dispatchId: 1 }); // Dispatch lookup
cashCollectionSchema.index({ 'picklistCollection.pickListId': 1 }); // Nested picklist lookup
cashCollectionSchema.index({ 'counterSalesCollection.orders.counterSaleOrderId': 1 }); // Counter sale lookup
cashCollectionSchema.index({ createdAt: -1 }); // Recent collections
// NEW: Critical indexes for the main list query filter ($ne: true on unindexed fields = full scan)
cashCollectionSchema.index({ isCounterSaleCollection: 1, collectionDate: -1 });
cashCollectionSchema.index({ isCreditPaymentCollection: 1, collectionDate: -1 });
const CashCollection = mongoose.model('CashCollection', cashCollectionSchema);

export default CashCollection;
