import mongoose from 'mongoose';

const counterSaleCustomerSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  phone: {
    type: String,
    required: true,
    unique: true,
    match: /^[6-9]\d{9}$/
  },
  customerType: {
    type: String,
    enum: ['Wholesaler', 'Retailer'],
    required: true
  },
  // Reference to original customer in Retailer/Wholesaler table
  originalCustomerId: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'originalCustomerType'
  },
  originalCustomerType: {
    type: String,
    enum: ['Retailer', 'Wholesaler']
  },
  active: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Indexes
// Note: phone already has unique: true in schema, no need for duplicate index
counterSaleCustomerSchema.index({ customerType: 1 });
counterSaleCustomerSchema.index({ createdAt: -1 });

export default mongoose.model('CounterSaleCustomer', counterSaleCustomerSchema);
