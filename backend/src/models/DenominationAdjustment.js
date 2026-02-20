/**
 * Denomination Adjustment Model
 * Tracks when admin physically swaps cash notes while keeping the same total
 * e.g., 1×₹100 replaced with 10×₹10
 */

import mongoose from 'mongoose';

const denominationAdjustmentSchema = new mongoose.Schema({
  // The date for which denominations are being adjusted
  adjustmentDate: {
    type: Date,
    required: true,
    index: true
  },

  // Who performed the adjustment
  adjustedByName: {
    type: String,
    required: true,
    trim: true
  },

  adjustedByUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  // Before state — snapshot of denominations before adjustment
  before: {
    denominations: [{
      noteValue: { type: Number, required: true },
      noteCount: { type: Number, required: true }
    }],
    coins: { type: Number, default: 0 },
    total: { type: Number, required: true }
  },

  // After state — new denominations after adjustment
  after: {
    denominations: [{
      noteValue: { type: Number, required: true },
      noteCount: { type: Number, required: true }
    }],
    coins: { type: Number, default: 0 },
    total: { type: Number, required: true }
  },

  // Reason / notes
  remarks: {
    type: String,
    trim: true,
    default: ''
  }
}, {
  timestamps: true
});

denominationAdjustmentSchema.index({ adjustmentDate: -1, createdAt: -1 });

const DenominationAdjustment = mongoose.model('DenominationAdjustment', denominationAdjustmentSchema);
export default DenominationAdjustment;
