/**
 * Bifurcation Draft Model
 * Stores unsaved bifurcation work so it persists across page refreshes/browser close
 * Deleted automatically after successful save (submission)
 */

import mongoose from 'mongoose';

const bifurcationDraftSchema = new mongoose.Schema({
  // One draft per collection - upsert pattern
  collectionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CashCollection',
    required: true,
    unique: true,
    index: true
  },

  // All the bifurcation allocation arrays (stored as-is from frontend)
  cashAllocations: { type: Array, default: [] },
  chequeAllocations: { type: Array, default: [] },
  creditAllocations: { type: Array, default: [] },
  creditReceivedAllocations: { type: Array, default: [] },
  bounceReceivedAllocations: { type: Array, default: [] },
  billCancelledAllocations: { type: Array, default: [] },

  // Denomination editing state
  editDenominations: { type: Object, default: null },
  denominationSource: { type: String, default: null },

  // Active tab so user resumes where they left off
  activeTab: { type: String, default: 'cheque' },

  // Auto-expire after 24 hours (TTL index)
  savedAt: { 
    type: Date, 
    default: Date.now,
    expires: 86400 // 24 hours in seconds - MongoDB auto-deletes
  }
}, {
  timestamps: true
});

const BifurcationDraft = mongoose.model('BifurcationDraft', bifurcationDraftSchema);

export default BifurcationDraft;
