/**
 * Settlement Service
 * Handles settlement lock/unlock workflow and settlement calculations
 */

import CashCollection from '../models/CashCollection.js';
import mongoose from 'mongoose';
import * as calculationEngine from './calculationEngine.js';

/**
 * Lock settlement (Accountant saves and locks)
 * @param {String} collectionId - Collection ID
 * @param {String} userId - User locking the settlement
 * @param {String} reason - Reason for locking
 * @returns {Object} Updated collection
 */
export const lockSettlement = async (collectionId, userId, reason = 'Settlement finalized by accountant') => {
  try {
    const collection = await CashCollection.findById(collectionId);
    
    if (!collection) {
      throw new Error('Collection not found');
    }
    
    if (collection.settlementLocked) {
      throw new Error('Settlement is already locked');
    }
    
    // Verify bifurcation is complete (optional check)
    // You can add validation here if needed
    
    collection.settlementLocked = true;
    collection.lockedBy = userId;
    collection.lockedAt = new Date();
    collection.lockReason = reason;
    collection.status = 'Reconciled'; // Update status to reconciled
    
    // Add to transaction history
    collection.transactionHistory.push({
      action: 'Reconciled',
      timestamp: new Date(),
      userId: userId,
      remarks: reason,
      metadata: {
        type: 'settlement_lock'
      }
    });
    
    await collection.save();
    
    console.log(`🔒 Settlement locked for collection ${collection._id} by user ${userId}`);
    return collection;
  } catch (error) {
    console.error('Error in lockSettlement:', error);
    throw error;
  }
};

/**
 * Unlock settlement (Admin only)
 * @param {String} collectionId - Collection ID
 * @param {String} userId - Admin user unlocking
 * @param {String} reason - Reason for unlocking
 * @returns {Object} Updated collection
 */
export const unlockSettlement = async (collectionId, userId, reason = 'Unlocked by admin for corrections') => {
  try {
    const collection = await CashCollection.findById(collectionId);
    
    if (!collection) {
      throw new Error('Collection not found');
    }
    
    if (!collection.settlementLocked) {
      throw new Error('Settlement is not locked');
    }
    
    // Store previous lock info before unlocking
    const previousLock = {
      lockedBy: collection.lockedBy,
      lockedAt: collection.lockedAt,
      lockReason: collection.lockReason
    };
    
    collection.settlementLocked = false;
    collection.lockedBy = null;
    collection.lockedAt = null;
    collection.lockReason = null;
    collection.status = 'Verified'; // Change status back to verified
    
    // Add to transaction history
    collection.transactionHistory.push({
      action: 'Updated',
      timestamp: new Date(),
      userId: userId,
      remarks: reason,
      metadata: {
        type: 'settlement_unlock',
        previousLock
      }
    });
    
    await collection.save();
    
    console.log(`🔓 Settlement unlocked for collection ${collection._id} by admin ${userId}`);
    return collection;
  } catch (error) {
    console.error('Error in unlockSettlement:', error);
    throw error;
  }
};

/**
 * Get settlement status
 * @param {String} collectionId - Collection ID
 * @returns {Object} Settlement status info
 */
export const getSettlementStatus = async (collectionId) => {
  try {
    const collection = await CashCollection.findById(collectionId)
      .populate('lockedBy', 'name role')
      .select('settlementLocked lockedBy lockedAt lockReason status segregationStatus');
    
    if (!collection) {
      throw new Error('Collection not found');
    }
    
    return {
      isLocked: collection.settlementLocked,
      lockedBy: collection.lockedBy,
      lockedAt: collection.lockedAt,
      lockReason: collection.lockReason,
      status: collection.status,
      segregationStatus: collection.segregationStatus,
      canUnlock: collection.settlementLocked // Only admins can unlock (check role in controller)
    };
  } catch (error) {
    console.error('Error in getSettlementStatus:', error);
    throw error;
  }
};

/**
 * Calculate and save settlement totals
 * Updates all calculated fields using calculation engine
 * @param {String} collectionId - Collection ID
 * @returns {Object} Updated collection with calculations
 */
export const calculateAndSaveSettlement = async (collectionId) => {
  try {
    const collection = await CashCollection.findById(collectionId);
    
    if (!collection) {
      throw new Error('Collection not found');
    }
    
    if (collection.settlementLocked) {
      throw new Error('Cannot recalculate - settlement is locked');
    }
    
    // Calculate Net Sale
    collection.netSale = calculationEngine.calculateNetSale(collection);
    
    // Calculate Expected Cash
    collection.expectedCashCalculated = calculationEngine.calculateExpectedCash(collection);
    
    // Calculate Cash Difference
    collection.cashDifference = calculationEngine.calculateCashDifference(collection);
    
    // Calculate RGB Difference
    collection.rgbDifference = calculationEngine.calculateRGBDifference(collection);
    
    // Calculate Pending Amounts
    collection.pendingCash = Math.abs(collection.cashDifference);
    collection.pendingCheques = calculationEngine.calculatePendingCheques(collection.chequeAllocations || []);
    collection.pendingRGB = Math.abs(collection.rgbDifference);
    
    // Calculate Overall Pending (sum of all pending)
    collection.overallPendingAmount = 
      collection.pendingCash + 
      collection.pendingCheques + 
      (collection.pendingCredits || 0) + 
      (collection.pendingBounces || 0) + 
      collection.pendingRGB;
    
    await collection.save();
    
    console.log(`💰 Settlement calculations updated for collection ${collection._id}`);
    return collection;
  } catch (error) {
    console.error('Error in calculateAndSaveSettlement:', error);
    throw error;
  }
};

/**
 * Get all locked settlements
 * @param {Object} filters - Optional filters
 * @returns {Array} Locked settlements
 */
export const getLockedSettlements = async (filters = {}) => {
  try {
    const query = {
      settlementLocked: true
    };
    
    if (filters.startDate || filters.endDate) {
      query.lockedAt = {};
      if (filters.startDate) query.lockedAt.$gte = new Date(filters.startDate);
      if (filters.endDate) query.lockedAt.$lte = new Date(filters.endDate);
    }
    
    if (filters.driverId) {
      query.driverId = filters.driverId;
    }
    
    const settlements = await CashCollection.find(query)
      .populate('driverId', 'name phone')
      .populate('lockedBy', 'name role')
      .select('collectionDate driverId lockedBy lockedAt lockReason overallPendingAmount netSale')
      .sort({ lockedAt: -1 })
      .limit(filters.limit || 50)
      .lean();  // OPTIMIZATION: Use lean() for read-only queries
    
    return settlements;
  } catch (error) {
    console.error('Error in getLockedSettlements:', error);
    throw error;
  }
};

/**
 * Accountant edit fields (before locking)
 * @param {String} collectionId - Collection ID
 * @param {Object} editData - Data to edit
 * @param {String} userId - Accountant user ID
 * @returns {Object} Updated collection
 */
export const accountantEdit = async (collectionId, editData, userId) => {
  try {
    const collection = await CashCollection.findById(collectionId);
    
    if (!collection) {
      throw new Error('Collection not found');
    }
    
    if (collection.settlementLocked) {
      throw new Error('Cannot edit - settlement is locked');
    }
    
    // Accountant can edit specific fields:
    // - Cheque details (in chequeAllocations)
    // - Online payment mode (in onlinePayments)
    // - Shop name for credit (in creditAllocations)
    
    const allowedUpdates = {};
    const changes = {};
    
    if (editData.chequeAllocations) {
      allowedUpdates.chequeAllocations = editData.chequeAllocations;
      changes.chequeAllocations = 'Updated cheque details';
    }
    
    if (editData.onlinePayments) {
      allowedUpdates.onlinePayments = editData.onlinePayments;
      changes.onlinePayments = 'Updated online payment details';
    }
    
    if (editData.creditAllocations) {
      allowedUpdates.creditAllocations = editData.creditAllocations;
      changes.creditAllocations = 'Updated credit shop names';
    }
    
    if (editData.notes) {
      allowedUpdates.notes = editData.notes;
      changes.notes = 'Updated notes';
    }
    
    // Update accountant edit tracking
    allowedUpdates.accountantEditedBy = userId;
    allowedUpdates.accountantEditedAt = new Date();
    if (editData.accountantEditNotes) {
      allowedUpdates.accountantEditNotes = editData.accountantEditNotes;
    }
    
    // Add to transaction history
    collection.transactionHistory.push({
      action: 'Updated',
      timestamp: new Date(),
      userId: userId,
      remarks: editData.accountantEditNotes || 'Accountant edits',
      metadata: {
        type: 'accountant_edit',
        changes
      }
    });
    
    Object.assign(collection, allowedUpdates);
    await collection.save();
    
    console.log(`✏️ Accountant edits saved for collection ${collection._id}`);
    return collection;
  } catch (error) {
    console.error('Error in accountantEdit:', error);
    throw error;
  }
};

/**
 * Get settlement history (lock/unlock audit trail)
 * @param {String} collectionId - Collection ID
 * @returns {Array} Transaction history related to settlement
 */
export const getSettlementHistory = async (collectionId) => {
  try {
    const collection = await CashCollection.findById(collectionId)
      .select('transactionHistory')
      .populate('transactionHistory.userId', 'name role');
    
    if (!collection) {
      throw new Error('Collection not found');
    }
    
    // Filter only settlement-related transactions
    const settlementHistory = collection.transactionHistory.filter(
      t => t.metadata?.type === 'settlement_lock' || 
           t.metadata?.type === 'settlement_unlock' ||
           t.metadata?.type === 'accountant_edit'
    );
    
    return settlementHistory.sort((a, b) => b.timestamp - a.timestamp);
  } catch (error) {
    console.error('Error in getSettlementHistory:', error);
    throw error;
  }
};

export default {
  lockSettlement,
  unlockSettlement,
  getSettlementStatus,
  calculateAndSaveSettlement,
  getLockedSettlements,
  accountantEdit,
  getSettlementHistory
};
