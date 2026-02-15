import mongoose from 'mongoose';

const customerPricingSchema = new mongoose.Schema({
  // The wholesaler customer this pricing applies to
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Wholesaler',
    required: true
  },
  customerName: {
    type: String,
    required: true
  },
  customerPhone: {
    type: String
  },
  // The product with custom rate
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  productCode: {
    type: String
  },
  productName: {
    type: String
  },
  // Custom rate for this customer
  customRate: {
    type: Number,
    required: true,
    min: 0
  },
  // Default rate at time of setting (for reference)
  defaultRate: {
    type: Number,
    default: 0
  },
  // Who set this pricing
  setBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  active: {
    type: Boolean,
    default: true
  },
  notes: {
    type: String,
    maxlength: 500
  }
}, {
  timestamps: true
});

// Compound unique index: one custom rate per customer per product
customerPricingSchema.index({ customerId: 1, productId: 1 }, { unique: true });
// Quick lookup by customer
customerPricingSchema.index({ customerId: 1, active: 1 });

const CustomerPricing = mongoose.model('CustomerPricing', customerPricingSchema);

export default CustomerPricing;
