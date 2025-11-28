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
  active: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Indexes
counterSaleCustomerSchema.index({ phone: 1 });
counterSaleCustomerSchema.index({ customerType: 1 });

export default mongoose.model('CounterSaleCustomer', counterSaleCustomerSchema);
