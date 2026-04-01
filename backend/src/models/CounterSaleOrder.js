import mongoose from 'mongoose';

const counterSaleOrderSchema = new mongoose.Schema({
  orderNumber: {
    type: String,
    unique: true,
    sparse: true // Allow null temporarily until pre-save hook sets it
  },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CounterSaleCustomer',
    required: true
  },
  customerName: String,
  customerPhone: String,
  customerType: {
    type: String,
    enum: ['Wholesaler', 'Retailer']
  },
  items: [{
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },
    productCode: String,
    productName: String,
    quantity: {
      type: Number,
      required: true,
      min: 0.01
    },
    pricePerUnit: {
      type: Number,
      default: 0
    },
    packSize: {
      type: Number,
      default: 12
    }
  }],
  totalAmount: {
    type: Number,
    default: 0
  },
  // Paid amount tracking for credit payments
  paidAmount: {
    type: Number,
    default: 0
  },
  lastPaymentDate: Date,
  lastPaymentMode: String,
  status: {
    type: String,
    enum: ['Pending', 'Approved', 'Cancelled', 'Deleted'],
    default: 'Pending'
  },
  paymentStatus: {
    type: String,
    enum: ['Credited', 'Partial', 'Paid'],
    default: 'Credited' // Unpaid by default
  },
  paymentDetails: [{
    paymentType: {
      type: String,
      enum: ['Cash', 'Cheque', 'Credit']
    },
    amount: Number,
    chequeNumber: String,
    chequeDate: Date,
    bankName: String,
    chequeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChequeManagement'
    },
    chequeStatus: String,
    creditUpdated: Boolean,
    denominations: {
      note2000: { type: Number, default: 0 },
      note500: { type: Number, default: 0 },
      note200: { type: Number, default: 0 },
      note100: { type: Number, default: 0 },
      note50: { type: Number, default: 0 },
      note20: { type: Number, default: 0 },
      note10: { type: Number, default: 0 },
      coins: { type: Number, default: 0 }  // Total coins amount (not individual counts)
    },
    paidAt: Date,
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  }],
  paymentMethod: {
    type: String,
    enum: ['Cash', 'Cheque', 'Online', null],
    default: null
  },
  paymentDate: Date,
  creditManagementId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CreditManagement'
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvedAt: Date,
  notes: String,
  // Who created this bill (person name from dropdown)
  whoCreated: {
    type: String,
    default: null
  },
  // Optional description/remark for the order (shown on bill and order views)
  description: {
    type: String,
    default: null
  },
  // PDF Bill fields
  billPdfPath: String,
  billPdfFileName: String,
  
  // Driver Assignment for delivery
  assignedDriver: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver'
  },
  assignedDriverName: String,
  assignedAt: Date,
  driverLoadId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'DriverLoad'
  },
  deliveryStatus: {
    type: String,
    enum: ['NotAssigned', 'Assigned', 'InTransit', 'Delivered', 'PartialDelivery', 'Returned'],
    default: 'NotAssigned'
  },
  deliveredAt: Date,
  // Stock deduction tracking - to prevent double deduction
  stockDeducted: {
    type: Boolean,
    default: false
  },
  stockDeductedAt: Date,
  stockDeductedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Auto-generate order number
counterSaleOrderSchema.pre('save', async function(next) {
  if (this.isNew && !this.orderNumber) {
    try {
      // Get the last order number
      const lastOrder = await mongoose.model('CounterSaleOrder')
        .findOne({})
        .sort({ createdAt: -1 })
        .select('orderNumber')
        .lean();
      
      let nextNumber = 1;
      if (lastOrder && lastOrder.orderNumber) {
        // Extract number from CS-000001 format
        const lastNumber = parseInt(lastOrder.orderNumber.split('-')[1]);
        nextNumber = lastNumber + 1;
      }
      
      this.orderNumber = `CS-${String(nextNumber).padStart(6, '0')}`;
    } catch (error) {
      console.error('Error generating order number:', error);
      // Fallback to timestamp-based number
      this.orderNumber = `CS-${Date.now()}`;
    }
  }
  next();
});

// Indexes for performance optimization
// Note: orderNumber already has unique: true in schema, no need for duplicate index
counterSaleOrderSchema.index({ customerId: 1 });
counterSaleOrderSchema.index({ status: 1, createdAt: -1 }); // Combined for filtering
counterSaleOrderSchema.index({ paymentStatus: 1 });
counterSaleOrderSchema.index({ createdAt: -1 });
counterSaleOrderSchema.index({ customerId: 1, createdAt: -1 }); // Per-customer order history sorted by date
counterSaleOrderSchema.index({ orderNumber: 1 }); // orderNumber is queried constantly in CreditLedger lookups
counterSaleOrderSchema.index({ whoCreated: 1, createdAt: -1 }); // getAllOrders filter
counterSaleOrderSchema.index({ approvedAt: 1, status: 1 }); // Date range filtering in getAllOrders
counterSaleOrderSchema.index({ status: 1, paymentStatus: 1, createdAt: -1 }); // Complex filter queries

export default mongoose.model('CounterSaleOrder', counterSaleOrderSchema);
