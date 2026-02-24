/**
 * Retailer Model
 * Represents shops/retailers where products are delivered
 */

import mongoose from 'mongoose';

const retailerSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Retailer name is required'],
    trim: true,
    minlength: [2, 'Name must be at least 2 characters long'],
    maxlength: [200, 'Name cannot exceed 200 characters']
  },
  managerName: {
    type: String,
    trim: true,
    maxlength: [100, 'Manager name cannot exceed 100 characters']
  },
  address: {
    type: String,
    trim: true,
    maxlength: [500, 'Address cannot exceed 500 characters'],
    default: ''
  },
  phone: {
    type: String,
    trim: true,
    default: ''
  },
  route: {
    type: String,
    required: [true, 'Route is required'],
    trim: true,
    maxlength: [100, 'Route name cannot exceed 100 characters']
  },
  active: {
    type: Boolean,
    default: true
  },
  
  // Premium stores can take unlimited credit (no driver credit limit applies)
  isPremium: {
    type: Boolean,
    default: false
  },
  
  // Counter Sale Customer Flag - identifies customers created via Counter Sale App
  isCounterCustomer: {
    type: Boolean,
    default: false
  },
  
  // Reference to CounterSaleCustomer if created from counter sale
  counterSaleCustomerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CounterSaleCustomer'
  },
  
  // Credit Tracking
  totalCreditBalance: {
    type: Number,
    default: 0,
    min: 0
  },
  lastCreditUpdate: {
    type: Date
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

// Indexes for performance optimization
retailerSchema.index({ route: 1, active: 1 }); // Route-based active retailers
retailerSchema.index({ managerName: 1, active: 1 }); // Manager-based active retailers
retailerSchema.index({ active: 1, route: 1 }); // Active retailers by route
retailerSchema.index({ name: 'text', address: 'text', managerName: 'text' }); // Text search
retailerSchema.index({ active: 1, createdAt: -1 }); // Recent active retailers
retailerSchema.index({ route: 1, name: 1 }); // Sorted by route and name

const Retailer = mongoose.model('Retailer', retailerSchema);

export default Retailer;
