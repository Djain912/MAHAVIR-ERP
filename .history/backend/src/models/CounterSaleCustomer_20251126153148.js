import mongoose from 'mongoose';

const counterSaleCustomerSchema = new mongoose.Schema({
  phone: {
    type: String,
    required: true,
    unique: true,
    index: true,
    trim: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  customerType: {
    type: String,
    enum: ['Wholesaler', 'Retailer'],
    required: true
  },
  address: {
    type: String,
    default: ''
  },
  gstNumber: {
    type: String,
    default: ''
  },
  email: {
    type: String,
    default: ''
  },
  
  // Account status
  isActive: {
    type: Boolean,
    default: true
  },
  isBlocked: {
    type: Boolean,
    default: false
  },
  
  // Statistics
  totalOrders: {
    type: Number,
    default: 0
  },
  totalPurchaseAmount: {
    type: Number,
    default: 0
  },
  outstandingAmount: {
    type: Number,
    default: 0
  },
  
  // Last activity
  lastOrderDate: {
    type: Date,
    default: null
  },
  lastLoginDate: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

// Indexes
counterSaleCustomerSchema.index({ phone: 1 });
counterSaleCustomerSchema.index({ customerType: 1 });
counterSaleCustomerSchema.index({ isActive: 1 });

const CounterSaleCustomer = mongoose.model('CounterSaleCustomer', counterSaleCustomerSchema);

export default CounterSaleCustomer;
