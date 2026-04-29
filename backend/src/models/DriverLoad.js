/**
 * DriverLoad Model
 * Combined driver load tracking - Picklist + Manual Products + Counter Sales
 * This is the central record for everything a driver takes out for delivery
 */

import mongoose from 'mongoose';

// Manual product assignment schema (products added by admin to specific parties)
const manualProductSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product'
  },
  productCode: String,
  productName: {
    type: String,
    required: true
  },
  quantity: {
    type: Number,
    required: true,
    min: 1
  },
  mrp: {
    type: Number,
    default: 0
  },
  isRgb: {
    type: Boolean,
    default: false
  },
  // Party assignment
  partyType: {
    type: String,
    enum: ['Retailer', 'Wholesaler']
  },
  partyId: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'manualProducts.partyType'
  },
  partyName: {
    type: String,
    required: true
  },
  partyPhone: String,
  // Delivery tracking
  deliveryStatus: {
    type: String,
    enum: ['Pending', 'Delivered', 'Partial', 'Returned'],
    default: 'Pending'
  },
  deliveredQty: {
    type: Number,
    default: 0
  },
  returnedQty: {
    type: Number,
    default: 0
  },
  deliveredAt: Date,
  addedAt: {
    type: Date,
    default: Date.now
  },
  notes: String
});

// Counter sale order reference schema
const counterSaleRefSchema = new mongoose.Schema({
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CounterSaleOrder',
    required: true
  },
  orderNumber: String,
  customerName: String,
  customerPhone: String,
  customerType: {
    type: String,
    enum: ['Wholesaler', 'Retailer']
  },
  items: [{
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product'
    },
    productCode: String,
    productName: String,
    quantity: Number,
    pricePerUnit: Number
  }],
  totalAmount: {
    type: Number,
    default: 0
  },
  // Delivery tracking
  deliveryStatus: {
    type: String,
    enum: ['Pending', 'Delivered', 'Partial', 'Returned'],
    default: 'Pending'
  },
  deliveredAt: Date,
  notes: String
});

const driverLoadSchema = new mongoose.Schema({
  // Load identification
  loadNumber: {
    type: String,
    unique: true
    // Auto-generated in pre-save hook
  },
  
  // Driver assignment
  driverId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver',
    required: true,
    index: true
  },
  driverName: {
    type: String,
    required: true
  },
  driverPhone: String,
  
  // ====== SCHEDULING ======
  // scheduledDate: The DATE this load is scheduled for delivery (driver sees this on this day)
  // This is the key field - admin schedules loads for future dates
  scheduledDate: {
    type: Date,
    required: true,
    index: true
  },
  
  // loadDate is when the load was actually created/loaded
  loadDate: {
    type: Date,
    default: Date.now,
    index: true
  },
  
  // ====== PICKLIST SOURCE ======
  pickListId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'PickListExtracted'
  },
  pickListNumber: String,
  pickListItems: [{
    itemCode: String,
    itemName: String,
    fullItemCode: String,
    category1: String,
    category2: String,
    mrp: Number,
    loQty: Number,
    sellQty: Number,
    totalLoadInQty: Number,
    isRgb: Boolean,
    // Party info from picklist (if available)
    partyName: String,
    partyCode: String
  }],
  pickListTotals: {
    totalItems: { type: Number, default: 0 },
    totalLoQty: { type: Number, default: 0 },
    totalSellQty: { type: Number, default: 0 },
    totalLoadInQty: { type: Number, default: 0 },
    totalMrpValue: { type: Number, default: 0 },
    totalCollected: { type: Number, default: 0 },
    rgbItems: { type: Number, default: 0 },
    // RGB Total from "Total of RGB" row - for RGB bottle tracking
    rgbTotalSellQty: { type: Number, default: 0 },
    rgbTotalLoQty: { type: Number, default: 0 }
  },
  
  // ====== MANUAL PRODUCTS ======
  manualProducts: [manualProductSchema],
  manualProductsTotals: {
    totalItems: { type: Number, default: 0 },
    totalQuantity: { type: Number, default: 0 },
    totalValue: { type: Number, default: 0 }
  },
  
  // ====== COUNTER SALE ORDERS ======
  counterSaleOrders: [counterSaleRefSchema],
  counterSalesTotals: {
    totalOrders: { type: Number, default: 0 },
    totalItems: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 }
  },
  
  // ====== COMBINED TOTALS ======
  grandTotals: {
    totalStockValue: { type: Number, default: 0 },
    totalExpectedCollection: { type: Number, default: 0 },
    totalItems: { type: Number, default: 0 }
  },
  
  // ====== STATUS TRACKING ======
  status: {
    type: String,
    enum: ['Draft', 'Assigned', 'InProgress', 'Completed', 'Settled'],
    default: 'Draft',
    index: true
  },
  
  // Draft mode tracking (TRUE until finalized)
  isDraft: {
    type: Boolean,
    default: true,
    index: true
  },
  
  // Finalization tracking
  finalizedAt: Date,
  finalizedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  
  // Start/End tracking
  startedAt: Date,
  completedAt: Date,
  
  // ====== COLLECTION TRACKING ======
  collectionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CashCollection'
  },
  totalCollected: {
    type: Number,
    default: 0
  },
  collectionStatus: {
    type: String,
    enum: ['Pending', 'Partial', 'Complete'],
    default: 'Pending'
  },
  
  // ====== ADMIN TRACKING ======
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  notes: String,
  
  // Vehicle info (from picklist or manual)
  vehicleNumber: String,
  route: String
  
}, {
  timestamps: true
});

// Auto-generate load number based on scheduled date.
// Uses findOne+sort on the loadNumber regex pattern instead of countDocuments
// to avoid race conditions where two concurrent saves both see the same count.
driverLoadSchema.pre('save', async function(next) {
  if (this.isNew && !this.loadNumber) {
    try {
      const schedDate = this.scheduledDate || new Date();
      const dateStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(schedDate).replace(/-/g, '');

      // Find the highest existing loadNumber for this date by sorting descending
      const lastLoad = await mongoose.model('DriverLoad').findOne(
        { loadNumber: { $regex: `^DL-${dateStr}-` } },
        { loadNumber: 1 }
      ).sort({ loadNumber: -1 }).lean();

      let seq = 1;
      if (lastLoad) {
        const parts = lastLoad.loadNumber.split('-');
        seq = (parseInt(parts[parts.length - 1], 10) || 0) + 1;
      }

      this.loadNumber = `DL-${dateStr}-${String(seq).padStart(3, '0')}`;
    } catch (error) {
      console.error('Error generating load number:', error);
      this.loadNumber = `DL-${Date.now()}`;
    }
  }
  next();
});

// Calculate totals before save
driverLoadSchema.pre('save', function(next) {
  // Calculate manual products totals
  if (this.manualProducts && this.manualProducts.length > 0) {
    this.manualProductsTotals = {
      totalItems: this.manualProducts.length,
      totalQuantity: this.manualProducts.reduce((sum, p) => sum + (p.quantity || 0), 0),
      totalValue: this.manualProducts.reduce((sum, p) => sum + ((p.mrp || 0) * (p.quantity || 0)), 0)
    };
  }
  
  // Calculate counter sales totals
  if (this.counterSaleOrders && this.counterSaleOrders.length > 0) {
    this.counterSalesTotals = {
      totalOrders: this.counterSaleOrders.length,
      totalItems: this.counterSaleOrders.reduce((sum, o) => 
        sum + (o.items?.reduce((s, i) => s + (i.quantity || 0), 0) || 0), 0),
      totalAmount: this.counterSaleOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0)
    };
  }
  
  // Calculate grand totals
  // Use totalCollected from picklist (actual expected amount), not MRP value
  const pickListValue = this.pickListTotals?.totalCollected || this.pickListTotals?.totalMrpValue || 0;
  const manualValue = this.manualProductsTotals?.totalValue || 0;
  const counterSaleValue = this.counterSalesTotals?.totalAmount || 0;
  
  this.grandTotals = {
    totalStockValue: pickListValue + manualValue,
    totalExpectedCollection: pickListValue + manualValue + counterSaleValue,
    totalItems: (this.pickListTotals?.totalItems || 0) + 
                (this.manualProductsTotals?.totalItems || 0) + 
                (this.counterSalesTotals?.totalItems || 0)
  };
  
  next();
});

// Indexes
// Note: loadNumber already has unique: true in schema, driverId has index: true
// Only add compound/non-duplicate indexes
driverLoadSchema.index({ scheduledDate: -1 }); // For date-based queries
driverLoadSchema.index({ status: 1, scheduledDate: -1 }); // Status filtering
driverLoadSchema.index({ driverId: 1, scheduledDate: -1 }); // Driver's loads by date
driverLoadSchema.index({ pickListId: 1 }); // Picklist lookup
driverLoadSchema.index({ 'counterSaleOrders.orderId': 1 }); // Counter sale lookup
driverLoadSchema.index({ createdAt: -1 }); // Recent loads
driverLoadSchema.index({ collectionId: 1 }); // Lookup load by cash collection
driverLoadSchema.index({ driverId: 1, status: 1 }); // Driver's loads by status (active load check)
driverLoadSchema.index({ status: 1, driverId: 1, scheduledDate: -1 }); // Full driver-status-date query

const DriverLoad = mongoose.model('DriverLoad', driverLoadSchema);

export default DriverLoad;
