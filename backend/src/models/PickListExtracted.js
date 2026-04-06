/**
 * PickList Extracted Model
 * Stores extracted pick list data from PDF files
 * v2.0 - Added approval workflow and RGB tracking
 */

import mongoose from 'mongoose';

const pickListItemSchema = new mongoose.Schema({
  itemCode: {
    type: String,
    required: true,
    trim: true
  },
  itemName: {
    type: String,
    required: true,
    trim: true
  },
  fullItemCode: {
    type: String,
    trim: true
  },
  category1: {
    type: String,
    trim: true
  },
  category2: {
    type: String,
    trim: true
  },
  mrp: {
    type: Number,
    required: true
  },
  loQty: {
    type: Number,
    default: 0
  },
  sellQty: {
    type: Number,
    default: 0
  },
  totalLoadInQty: {
    type: Number,
    default: 0
  },
  // RGB flag for each item
  isRgb: {
    type: Boolean,
    default: false
  },
  // RGB tracking per item
  actualSoldQty: {
    type: Number,
    default: 0
  },
  returnedFullQty: {
    type: Number,
    default: 0
  },
  returnedEmptyQty: {
    type: Number,
    default: 0
  },
  missingEmptyQty: {
    type: Number,
    default: 0
  }
});

const pickListExtractedSchema = new mongoose.Schema({
  pickListNumber: {
    type: String,
    required: [true, 'Pick list number is required'],
    trim: true
  },
  loadoutNumber: {
    type: String,
    required: [true, 'Loadout number is required'],
    unique: true,
    trim: true,
    index: true
  },
  vehicleNumber: {
    type: String,
    required: [true, 'Vehicle number is required'],
    trim: true,
    uppercase: true
  },
  createdDate: {
    type: Date,
    required: true
  },
  loadOutDate: {
    type: Date,
    required: true
  },
  loadoutType: {
    type: String,
    trim: true
  },
  route: {
    type: String,
    trim: true
  },
  salesMan: {
    type: String,
    trim: true
  },
  items: [pickListItemSchema],
  totalItems: {
    type: Number,
    default: 0
  },
  totalLoQty: {
    type: Number,
    default: 0
  },
  totalSellQty: {
    type: Number,
    default: 0
  },
  totalLoadInQty: {
    type: Number,
    default: 0
  },
  totalMRP: {
    type: Number,
    default: 0
  },

  // RGB Totals from "Total of RGB" row in the picklist summary page
  // These are extracted by the Python script and must be persisted
  rgbTotalSellQty: {
    type: Number,
    default: 0
  },
  rgbTotalLoQty: {
    type: Number,
    default: 0
  },

  // RGB Summary
  totalRgbItems: {
    type: Number,
    default: 0
  },
  totalNonRgbItems: {
    type: Number,
    default: 0
  },
  
  // Expected/Collected amounts
  expectedCollection: {
    type: Number,
    default: 0
  },
  totalCollected: {
    type: Number,
    default: 0
  },
  
  pdfFileName: {
    type: String,
    required: true
  },
  extractedAt: {
    type: Date,
    default: Date.now
  },
  extractionStatus: {
    type: String,
    enum: ['success', 'partial', 'failed'],
    default: 'success'
  },
  extractionMethod: {
    type: String,
    enum: ['table', 'text', 'manual', 'failed'],
    default: 'table'
  },
  pageCount: {
    type: Number,
    default: 1
  },
  extractionErrors: [{
    message: String,
    timestamp: Date
  }],
  active: {
    type: Boolean,
    default: true
  },
  
  // ====== APPROVAL WORKFLOW ======
  approvalStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending'
  },
  approvedAt: {
    type: Date
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvalNotes: {
    type: String
  },
  
  // ====== RGB BOTTLE TRACKING ======
  rgbBottleTracking: {
    // Total RGB bottles sent out (LO Qty)
    totalRgbLoQty: {
      type: Number,
      default: 0
    },
    // Total RGB bottles sold (Sell Qty)
    totalRgbSellQty: {
      type: Number,
      default: 0
    },
    // Expected returns: LO Qty - Sell Qty
    expectedReturns: {
      type: Number,
      default: 0
    },
    // Actual bottles returned by driver
    actualReturns: {
      type: Number,
      default: 0
    },
    // Short bottles: Expected - Actual (positive = short, negative = excess)
    shortBottles: {
      type: Number,
      default: 0
    },
    // Previous balance carried forward from last picklist
    previousBalance: {
      type: Number,
      default: 0
    },
    // Current balance after this picklist: previousBalance + shortBottles
    currentBalance: {
      type: Number,
      default: 0
    },
    // Date when bottles were returned
    returnedAt: {
      type: Date
    },
    // Notes about bottle return
    notes: {
      type: String
    }
  },
  
  // Stock reduction tracking (only after approval)
  stockReduced: {
    type: Boolean,
    default: false
  },
  stockReducedAt: {
    type: Date
  },
  stockReductionError: {
    type: String
  },
  
  // RGB (Returnable Glass Bottles) tracking
  rgbCratesLoaded: {
    type: Number,
    default: 0,
    min: [0, 'RGB crates loaded cannot be negative']
  },
  returnedFullCrates: {
    type: Number,
    default: 0,
    min: [0, 'Returned crates cannot be negative']
  },
  returnedEmptyCrates: {
    type: Number,
    default: 0,
    min: [0, 'Returned empty crates cannot be negative']
  },
  missingEmptyCrates: {
    type: Number,
    default: 0,
    min: [0, 'Missing crates cannot be negative']
  },
  actualSold: {
    type: Number,
    default: 0
  },
  
  // Financial reconciliation
  expectedTotal: {
    type: Number,
    default: 0
  },
  actualTotal: {
    type: Number,
    default: 0
  },
  variance: {
    type: Number,
    default: 0
  },
  variancePercentage: {
    type: Number,
    default: 0
  },
  
  // Status tracking
  returnStatus: {
    type: String,
    enum: ['pending', 'partial', 'complete'],
    default: 'pending'
  },
  isReconciled: {
    type: Boolean,
    default: false
  },
  reconciledAt: {
    type: Date
  },
  reconciledBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver'
  },
  
  // Linked records
  dispatchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'DriverDispatch'
  },
  collectionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CashCollection'
  },
  
  // ====== DRIVER ASSIGNMENT ======
  assignedDriver: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Driver'
  },
  assignedDriverName: {
    type: String,
    trim: true
  },
  assignedAt: {
    type: Date
  },
  assignedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  driverLoadId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'DriverLoad'
  }
}, {
  timestamps: true
});

// Indexes for efficient querying
pickListExtractedSchema.index({ vehicleNumber: 1 });
pickListExtractedSchema.index({ loadOutDate: -1 });
pickListExtractedSchema.index({ salesMan: 1 });
pickListExtractedSchema.index({ createdDate: -1 });
// Performance indexes: driver performance report filters on all 3 fields
pickListExtractedSchema.index({ approvalStatus: 1, active: 1, loadOutDate: -1 });
// Driver-filtered picklist queries
pickListExtractedSchema.index({ assignedDriver: 1, loadOutDate: -1 });

// Virtual for formatted dates
pickListExtractedSchema.virtual('formattedCreatedDate').get(function() {
  return this.createdDate ? this.createdDate.toLocaleDateString() : '';
});

pickListExtractedSchema.virtual('formattedLoadOutDate').get(function() {
  return this.loadOutDate ? this.loadOutDate.toLocaleDateString() : '';
});

const PickListExtracted = mongoose.model('PickListExtracted', pickListExtractedSchema);

export default PickListExtracted;
