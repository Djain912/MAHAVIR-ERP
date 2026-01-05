/**
 * PickList Model
 * Represents a pick list document extracted from PDF
 */

import mongoose from 'mongoose';

const pickListItemSchema = new mongoose.Schema({
  itemCode: {
    type: String,
    required: [true, 'Item code is required'],
    trim: true
  },
  itemName: {
    type: String,
    required: [true, 'Item name is required'],
    trim: true
  },
  mrp: {
    type: Number,
    min: [0, 'MRP cannot be negative']
  },
  loQty: {
    type: Number,
    default: 0,
    min: [0, 'LO Quantity cannot be negative']
  },
  category1: {
    type: String,
    trim: true
  },
  category2: {
    type: String,
    trim: true
  },
  sellQty: {
    type: Number,
    default: 0,
    min: [0, 'Sell quantity cannot be negative']
  },
  totLoadInQty: {
    type: Number,
    default: 0,
    min: [0, 'Total Load In Quantity cannot be negative']
  }
}, { _id: false });

const pickListSchema = new mongoose.Schema({
  loadoutNo: {
    type: String,
    required: [true, 'Loadout number is required'],
    unique: true,
    trim: true,
    index: true
  },
  loadoutType: {
    type: String,
    trim: true
  },
  loadOutDate: {
    type: Date,
    index: true
  },
  vehicleNo: {
    type: String,
    trim: true,
    uppercase: true
  },
  createdDate: {
    type: Date
  },
  salesMan: {
    type: String,
    trim: true
  },
  route: {
    type: String,
    trim: true
  },
  items: [pickListItemSchema],
  totalItems: {
    type: Number,
    default: 0
  },
  totalLOQty: {
    type: Number,
    default: 0
  },
  totalSalesQty: {
    type: Number,
    default: 0
  },
  totalLIQty: {
    type: Number,
    default: 0
  },
  expectedCollection: {
    type: Number,
    default: 0
  },
  totalCollected: {
    type: Number,
    default: 0
  },
  // RGB Total from "Total of RGB" row
  rgbTotalSellQty: {
    type: Number,
    default: 0
  },
  rgbTotalLoQty: {
    type: Number,
    default: 0
  },
  fileName: {
    type: String,
    trim: true
  },
  filePath: {
    type: String,
    trim: true
  },
  extractedText: {
    type: String
  },
  status: {
    type: String,
    enum: ['pending', 'processed', 'verified', 'confirmed', 'completed'],
    default: 'processed'
  },
  confirmedAt: {
    type: Date
  },
  stockDeducted: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Index for searching
pickListSchema.index({ loadoutNo: 'text', salesMan: 'text', vehicleNo: 'text', route: 'text' });

// Pre-save middleware to calculate totals
pickListSchema.pre('save', function(next) {
  if (this.items && this.items.length > 0) {
    this.totalItems = this.items.length;
    this.totalLOQty = this.items.reduce((sum, item) => sum + (item.loQty || 0), 0);
    this.totalSalesQty = this.items.reduce((sum, item) => sum + (item.sellQty || 0), 0);
    this.totalLIQty = this.items.reduce((sum, item) => sum + (item.totLoadInQty || 0), 0);
  }
  next();
});

const PickList = mongoose.model('PickList', pickListSchema);

export default PickList;
