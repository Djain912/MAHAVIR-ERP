/**
 * Counter Sale Model - Phone Order System
 * Track orders from wholesalers/retailers with admin approval workflow
 */

import mongoose from 'mongoose';

const counterSaleItemSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  productCode: {
    type: String,
    required: true
  },
  productName: {
    type: String,
    required: true
  },
  requestedQuantity: {
    type: Number,
    required: true,
    min: 0
  },
  approvedQuantity: {
    type: Number,
    default: 0,
    min: 0
  },
  price: {
    type: Number,
    default: 0,
    min: 0
  },
  amount: {
    type: Number,
    default: 0,
    min: 0
  }
});

const counterSaleOrderSchema = new mongoose.Schema({
  orderNumber: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  customerPhone: {
    type: String,
    required: true,
    index: true
  },
  customerName: {
    type: String,
    required: true
  },
  customerType: {
    type: String,
    enum: ['Wholesaler', 'Retailer'],
    required: true
  },
  items: [counterSaleItemSchema],
  
  // Order status
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'completed'],
    default: 'pending',
    index: true
  },
  isEditable: {
    type: Boolean,
    default: true
  },
  
  // Payment tracking
  paymentStatus: {
    type: String,
    enum: ['unpaid', 'paid'],
    default: 'unpaid',
    index: true
  },
  paymentMode: {
    type: String,
    enum: ['cash', 'cheque', 'online'],
    default: null
  },
  totalAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  paidAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Admin details
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  approvedAt: {
    type: Date,
    default: null
  },
  
  // Integration with existing modules
  cashCreditRecordId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CashCredit',
    default: null
  },
  chequeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Cheque',
    default: null
  },
  collectionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Collection',
    default: null
  },
  
  // Notes and remarks
  customerNotes: {
    type: String,
    default: ''
  },
  adminNotes: {
    type: String,
    default: ''
  },
  rejectionReason: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

// Indexes for better query performance
counterSaleOrderSchema.index({ createdAt: -1 });
counterSaleOrderSchema.index({ customerPhone: 1, createdAt: -1 });
counterSaleOrderSchema.index({ status: 1, createdAt: -1 });
counterSaleOrderSchema.index({ paymentStatus: 1 });

// Auto-generate order number
counterSaleOrderSchema.pre('save', async function(next) {
  if (this.isNew && !this.orderNumber) {
    const date = new Date();
    const dateStr = date.toISOString().split('T')[0].replace(/-/g, '');
    const count = await mongoose.model('CounterSaleOrder').countDocuments({
      createdAt: {
        $gte: new Date(date.setHours(0, 0, 0, 0)),
        $lt: new Date(date.setHours(23, 59, 59, 999))
      }
    });
    this.orderNumber = `CSO-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }
  next();
});

// Calculate total amount before saving
counterSaleOrderSchema.pre('save', function(next) {
  this.totalAmount = this.items.reduce((sum, item) => sum + item.amount, 0);
  next();
});

const CounterSaleOrder = mongoose.model('CounterSaleOrder', counterSaleOrderSchema);

export default CounterSaleOrder;
