/**
 * PurchaseBill Model
 * Tracks bill-wise stock purchases with invoice details
 * Each bill can have multiple products
 * Returns are tracked per product in pieces (not boxes)
 */

import mongoose from 'mongoose';

const purchaseBillItemSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  productName: {
    type: String,
    required: true
  },
  productCode: {
    type: String
  },
  packSize: {
    type: Number,
    default: 1,
    min: 1
  },
  // Quantity in boxes
  quantityBoxes: {
    type: Number,
    required: true,
    min: 0
  },
  // Purchase rate per box
  purchaseRate: {
    type: Number,
    required: true,
    min: 0
  },
  // Total amount for this item (quantityBoxes * purchaseRate)
  totalAmount: {
    type: Number,
    default: 0
  },
  // Returned pieces (not boxes!)
  returnedPieces: {
    type: Number,
    default: 0,
    min: 0
  },
  // Calculated remaining: boxes - (returnedPieces / packSize)
  // This is stored as boxes.pieces format for display (e.g., 99.14 means 99 boxes and 14 pieces)
  remainingDisplay: {
    type: String,
    default: '0'
  },
  // Actual remaining in boxes (for calculations)
  remainingBoxes: {
    type: Number,
    default: 0
  },
  returnHistory: [{
    returnedPieces: Number,
    reason: String,
    returnedAt: { type: Date, default: Date.now },
    returnedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  }]
});

// Pre-save hook to calculate totals
purchaseBillItemSchema.pre('save', function(next) {
  this.totalAmount = this.quantityBoxes * this.purchaseRate;
  
  // Calculate remaining boxes and pieces
  const totalPieces = this.quantityBoxes * this.packSize;
  const remainingPieces = totalPieces - this.returnedPieces;
  
  if (remainingPieces <= 0) {
    this.remainingBoxes = 0;
    this.remainingDisplay = '0';
  } else {
    const fullBoxes = Math.floor(remainingPieces / this.packSize);
    const loosePieces = remainingPieces % this.packSize;
    
    this.remainingBoxes = remainingPieces / this.packSize;
    
    if (loosePieces > 0) {
      // Format: boxes.pieces (e.g., 99.14 means 99 boxes and 14 pieces)
      this.remainingDisplay = `${fullBoxes}.${loosePieces.toString().padStart(2, '0')}`;
    } else {
      this.remainingDisplay = `${fullBoxes}`;
    }
  }
  
  next();
});

const purchaseBillSchema = new mongoose.Schema({
  // Bill/Invoice Details
  invoiceNumber: {
    type: String,
    required: [true, 'Invoice number is required'],
    trim: true,
    index: true
  },
  lrNumber: {
    type: String,
    trim: true
  },
  vehicleNumber: {
    type: String,
    trim: true,
    uppercase: true
  },
  // Bill Date
  billDate: {
    type: Date,
    default: Date.now
  },
  // Supplier/Vendor Info (optional)
  supplierName: {
    type: String,
    trim: true,
    default: 'Hindustan Coca-Cola'
  },
  // Items in this bill
  items: [purchaseBillItemSchema],
  // Bill Totals
  totalBoxes: {
    type: Number,
    default: 0
  },
  totalAmount: {
    type: Number,
    default: 0
  },
  totalReturnedPieces: {
    type: Number,
    default: 0
  },
  // Status
  status: {
    type: String,
    enum: ['active', 'partial-return', 'full-return', 'cancelled'],
    default: 'active'
  },
  // Notes
  notes: {
    type: String,
    trim: true,
    maxlength: 500
  },
  // Audit fields
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Pre-save hook to calculate bill totals
purchaseBillSchema.pre('save', function(next) {
  this.totalBoxes = this.items.reduce((sum, item) => sum + item.quantityBoxes, 0);
  this.totalAmount = this.items.reduce((sum, item) => sum + (item.quantityBoxes * item.purchaseRate), 0);
  this.totalReturnedPieces = this.items.reduce((sum, item) => sum + item.returnedPieces, 0);
  
  // Update status based on returns
  const hasReturns = this.totalReturnedPieces > 0;
  const allReturned = this.items.every(item => {
    const totalPieces = item.quantityBoxes * item.packSize;
    return item.returnedPieces >= totalPieces;
  });
  
  if (allReturned && this.items.length > 0) {
    this.status = 'full-return';
  } else if (hasReturns) {
    this.status = 'partial-return';
  } else {
    this.status = 'active';
  }
  
  next();
});

// Indexes for performance (invoiceNumber already has index: true in schema)
purchaseBillSchema.index({ billDate: -1 });
purchaseBillSchema.index({ status: 1 });
purchaseBillSchema.index({ createdAt: -1 });

// Virtual for formatted bill number
purchaseBillSchema.virtual('formattedBillNo').get(function() {
  return `INV-${this.invoiceNumber}`;
});

// Static method to parse packSize string like "(Pack of 24)" to number
purchaseBillSchema.statics.parsePackSize = function(packSizeStr) {
  if (!packSizeStr) return 1;
  
  // Handle formats like "(Pack of 24)", "Pack of 12", "24", etc.
  const match = packSizeStr.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 1;
};

// Instance method to add a product to the bill
purchaseBillSchema.methods.addItem = async function(productId, quantityBoxes, purchaseRate) {
  const Product = mongoose.model('Product');
  const product = await Product.findById(productId);
  
  if (!product) {
    throw new Error('Product not found');
  }
  
  const packSize = this.constructor.parsePackSize(product.packSize);
  
  this.items.push({
    productId: product._id,
    productName: product.brandFullName || product.name,
    productCode: product.code,
    packSize,
    quantityBoxes,
    purchaseRate: purchaseRate || product.purchaseRate || 0,
    remainingBoxes: quantityBoxes,
    remainingDisplay: `${quantityBoxes}`
  });
  
  return this;
};

// Instance method to return pieces from a specific item
purchaseBillSchema.methods.returnPieces = async function(itemIndex, pieces, reason, userId) {
  if (itemIndex < 0 || itemIndex >= this.items.length) {
    throw new Error('Invalid item index');
  }
  
  const item = this.items[itemIndex];
  const totalPieces = item.quantityBoxes * item.packSize;
  const maxReturnable = totalPieces - item.returnedPieces;
  
  if (pieces > maxReturnable) {
    throw new Error(`Cannot return ${pieces} pieces. Maximum returnable: ${maxReturnable}`);
  }
  
  // Add to return history
  item.returnHistory.push({
    returnedPieces: pieces,
    reason,
    returnedAt: new Date(),
    returnedBy: userId
  });
  
  // Update returned pieces count
  item.returnedPieces += pieces;
  
  // Recalculate remaining
  const remainingPieces = totalPieces - item.returnedPieces;
  const fullBoxes = Math.floor(remainingPieces / item.packSize);
  const loosePieces = remainingPieces % item.packSize;
  
  item.remainingBoxes = remainingPieces / item.packSize;
  
  if (loosePieces > 0) {
    item.remainingDisplay = `${fullBoxes}.${loosePieces.toString().padStart(2, '0')}`;
  } else {
    item.remainingDisplay = `${fullBoxes}`;
  }
  
  return this;
};

const PurchaseBill = mongoose.model('PurchaseBill', purchaseBillSchema);

export default PurchaseBill;
