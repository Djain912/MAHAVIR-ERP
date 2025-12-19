/**
 * Cheque Management Service
 * Business logic for cheque tracking and status management
 */

import ChequeManagement from '../models/ChequeManagement.js';
import Sale from '../models/Sale.js';
import Retailer from '../models/Retailer.js';
import Driver from '../models/Driver.js';
import CounterSaleOrder from '../models/CounterSaleOrder.js';
import * as creditService from './creditManagementService.js';
import mongoose from 'mongoose';

/**
 * Import cheques from sales
 * Run this to sync existing sale cheques to cheque management
 */
export const importChequesFromSales = async () => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    // Find all sales with cheques
    const sales = await Sale.find({
      'payments.cheque': { $exists: true, $ne: [] }
    }).populate('retailerId driverId');

    let imported = 0;
    
    for (const sale of sales) {
      for (const cheque of sale.payments.cheque) {
        // Check if already imported
        const exists = await ChequeManagement.findOne({
          chequeNumber: cheque.chequeNumber
        });
        
        if (!exists) {
          await ChequeManagement.create([{
            chequeNumber: cheque.chequeNumber,
            amount: cheque.amount,
            depositDate: cheque.uploadedAt || sale.saleDate,
            bankName: cheque.bankName || 'Not Specified',
            chequePhotoUrl: cheque.photoUrl,
            saleId: sale._id,
            retailerId: sale.retailerId,
            driverId: sale.driverId,
            status: 'Deposited',
            depositedAt: cheque.uploadedAt || sale.saleDate
          }], { session });
          
          imported++;
        }
      }
    }

    await session.commitTransaction();
    return { imported };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Get all cheques with filters
 */
export const getAllCheques = async (filters = {}) => {
  const {
    startDate,
    endDate,
    status,
    bankName,
    retailerId,
    driverId,
    chequeNumber,
    page = 1,
    limit = 50,
    sortBy = 'depositDate',
    sortOrder = 'desc'
  } = filters;

  // Build query
  const query = {};

  if (startDate || endDate) {
    query.depositDate = {};
    if (startDate) query.depositDate.$gte = new Date(startDate);
    if (endDate) query.depositDate.$lte = new Date(endDate);
  }

  if (status) {
    if (Array.isArray(status)) {
      query.status = { $in: status };
    } else {
      query.status = status;
    }
  }

  if (bankName) {
    query.bankName = new RegExp(bankName, 'i');
  }

  if (retailerId) query.retailerId = retailerId;
  if (driverId) query.driverId = driverId;
  if (chequeNumber) {
    query.chequeNumber = new RegExp(chequeNumber, 'i');
  }

  // Execute query with pagination
  const skip = (page - 1) * limit;
  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

  const [cheques, total] = await Promise.all([
    ChequeManagement.find(query)
      .populate('retailerId', 'name phone address')
      .populate('driverId', 'name phone')
      .populate('depositedBy', 'name')
      .populate('clearedBy', 'name')
      .populate('bouncedBy', 'name')
      .sort(sortOptions)
      .skip(skip)
      .limit(limit)
      .lean(),
    ChequeManagement.countDocuments(query)
  ]);

  return {
    cheques,
    pagination: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit)
    }
  };
};

/**
 * Get cheque summary for date range
 */
export const getChequeSummary = async (startDate, endDate) => {
  const summary = await ChequeManagement.getSummary(startDate, endDate);
  
  // Calculate totals
  const totals = {
    totalCheques: 0,
    totalAmount: 0,
    pending: { count: 0, amount: 0 },
    deposited: { count: 0, amount: 0 },
    cleared: { count: 0, amount: 0 },
    bounced: { count: 0, amount: 0 }
  };

  summary.forEach(item => {
    totals.totalCheques += item.count;
    totals.totalAmount += item.totalAmount;
    
    const status = item._id.toLowerCase();
    if (totals[status]) {
      totals[status].count = item.count;
      totals[status].amount = item.totalAmount;
    }
  });

  return totals;
};

/**
 * Get bank-wise summary
 */
export const getBankWiseSummary = async (startDate, endDate) => {
  return await ChequeManagement.getBankWiseSummary(startDate, endDate);
};

/**
 * Update single cheque status
 */
export const updateChequeStatus = async (chequeId, status, userId, remarks = '') => {
  const cheque = await ChequeManagement.findById(chequeId);
  
  if (!cheque) {
    throw new Error('Cheque not found');
  }

  // DEBUG: Log cheque details
  console.log('🔍 [CHEQUE STATUS UPDATE] Cheque Details:');
  console.log('  - Cheque Number:', cheque.chequeNumber);
  console.log('  - Current Status:', cheque.status);
  console.log('  - New Status:', status);
  console.log('  - Source:', cheque.source);
  console.log('  - CreatedFrom:', cheque.createdFrom);
  console.log('  - CreditUpdated:', cheque.creditUpdated);
  console.log('  - ShopType:', cheque.shopType);
  console.log('  - RetailerId:', cheque.retailerId);
  console.log('  - WholesalerId:', cheque.wholesalerId);

  // Validate status transition
  const validTransitions = {
    'Pending': ['Deposited', 'Cleared', 'Bounced', 'Cancelled'],
    'Deposited': ['Cleared', 'Bounced', 'Cancelled'],
    'Cleared': ['Bounced'], // Can re-bounce if needed
    'Bounced': ['Deposited', 'Cleared'], // Can re-deposit or mark as cleared
    'Cancelled': [] // Final state
  };

  if (!validTransitions[cheque.status].includes(status)) {
    throw new Error(`Cannot change status from ${cheque.status} to ${status}`);
  }

  // CRITICAL: If this is a recovery cheque (paid by cheque) and it bounces
  // Add its amount back to parent's outstanding amount
  if (status === 'Bounced' && cheque.isRecoveryCheque && cheque.parentChequeId && cheque.bounceRecoveryMethod === 'Cheque') {
    const parentCheque = await ChequeManagement.findById(cheque.parentChequeId);
    
    if (parentCheque) {
      // Subtract this recovery amount from parent's totalRecovered
      const newTotalRecovered = Math.max(0, (parentCheque.totalRecovered || 0) - cheque.recoveryAmount);
      
      // Add this amount back to parent's outstanding
      const newOutstanding = parentCheque.amount - newTotalRecovered;
      
      await ChequeManagement.findByIdAndUpdate(parentCheque._id, {
        $set: {
          totalRecovered: newTotalRecovered,
          outstandingAmount: newOutstanding,
          status: newOutstanding > 0 ? 'Bounced' : 'Cleared'
        }
      });
      
      console.log(`🔄 Recovery cheque ${cheque.chequeNumber} bounced - Added ₹${cheque.recoveryAmount} back to parent's outstanding`);
    }
  }

  // REVERSE: If this recovery cheque was bounced and is now being cleared
  // Add its amount back to parent's totalRecovered
  if (status === 'Cleared' && cheque.status === 'Bounced' && cheque.isRecoveryCheque && cheque.parentChequeId && cheque.bounceRecoveryMethod === 'Cheque') {
    const parentCheque = await ChequeManagement.findById(cheque.parentChequeId);
    
    if (parentCheque) {
      // Add this recovery amount back to parent's totalRecovered
      const newTotalRecovered = (parentCheque.totalRecovered || 0) + cheque.recoveryAmount;
      
      // Reduce parent's outstanding
      const newOutstanding = Math.max(0, parentCheque.amount - newTotalRecovered);
      
      await ChequeManagement.findByIdAndUpdate(parentCheque._id, {
        $set: {
          totalRecovered: newTotalRecovered,
          outstandingAmount: newOutstanding,
          status: newOutstanding === 0 ? 'Cleared' : 'Bounced'
        }
      });
      
      console.log(`✅ Recovery cheque ${cheque.chequeNumber} cleared - Added ₹${cheque.recoveryAmount} to parent's recovered amount`);
    }
  }

  // ========== COUNTER SALE CHEQUE CREDIT UPDATE ==========
  // When cheque from Counter Sale is CLEARED, update credit management
  if (status === 'Cleared' && !cheque.creditUpdated && cheque.createdFrom === 'Counter Sale') {
    const partyType = cheque.shopType; // 'Retailer' or 'Wholesaler'
    const partyId = cheque.retailerId || cheque.wholesalerId;
    
    if (partyType && partyId) {
      try {
        // Add payment to credit management now that cheque is cleared
        const updatedCreditRecord = await creditService.addCreditTransaction(
          partyType,
          partyId,
          {
            transactionType: 'Payment Received',
            amount: cheque.amount,
            paymentMethod: 'Cheque',
            chequeId: cheque._id,
            remarks: `Cheque ${cheque.chequeNumber} Cleared - Counter Sale Payment`,
            orderReference: cheque.counterSaleOrderId
          },
          userId
        );
        
        // Mark cheque as credit updated
        cheque.creditUpdated = true;
        cheque.creditManagementId = updatedCreditRecord?._id;
        
        console.log(`✅ Cheque ${cheque.chequeNumber} cleared - Credit updated for ${partyType}`);
        
        // Also update the counter sale order payment status
        if (cheque.counterSaleOrderId) {
          const order = await CounterSaleOrder.findById(cheque.counterSaleOrderId);
          if (order) {
            // Update cheque status in paymentDetails
            order.paymentDetails = order.paymentDetails.map(p => {
              if (p.chequeId && p.chequeId.toString() === cheque._id.toString()) {
                return { ...p.toObject(), chequeStatus: 'Cleared', creditUpdated: true };
              }
              return p;
            });
            
            // Recalculate payment status
            const cashPaid = order.paymentDetails
              .filter(p => p.paymentType === 'Cash')
              .reduce((sum, p) => sum + p.amount, 0);
            const clearedChequePaid = order.paymentDetails
              .filter(p => p.paymentType === 'Cheque' && p.chequeStatus === 'Cleared')
              .reduce((sum, p) => sum + p.amount, 0);
            
            const effectivePaid = cashPaid + clearedChequePaid;
            
            if (effectivePaid >= order.totalAmount) {
              order.paymentStatus = 'Paid';
            } else if (effectivePaid > 0) {
              order.paymentStatus = 'Partial';
            }
            
            await order.save();
            console.log(`✅ Counter Sale Order ${order.orderNumber} payment status updated`);
          }
        }
      } catch (error) {
        console.error(`❌ Error updating credit for cheque ${cheque.chequeNumber}:`, error);
      }
    }
  }

  // When cheque BOUNCES after being cleared, reverse the credit
  if (status === 'Bounced' && cheque.creditUpdated && cheque.createdFrom === 'Counter Sale') {
    const partyType = cheque.shopType;
    const partyId = cheque.retailerId || cheque.wholesalerId;
    
    if (partyType && partyId) {
      try {
        // Add negative adjustment to reverse the payment
        await creditService.addCreditTransaction(
          partyType,
          partyId,
          {
            transactionType: 'Credit Adjustment',
            amount: cheque.amount, // This will be ADDED to credit given (increasing outstanding)
            paymentMethod: 'Cheque',
            chequeId: cheque._id,
            remarks: `Cheque ${cheque.chequeNumber} BOUNCED - Reversing payment`
          },
          userId
        );
        
        cheque.creditUpdated = false; // Reset so it can be cleared again if re-deposited
        
        console.log(`⚠️ Cheque ${cheque.chequeNumber} bounced - Credit reversed for ${partyType}`);
        
        // Update counter sale order
        if (cheque.counterSaleOrderId) {
          const order = await CounterSaleOrder.findById(cheque.counterSaleOrderId);
          if (order) {
            order.paymentDetails = order.paymentDetails.map(p => {
              if (p.chequeId && p.chequeId.toString() === cheque._id.toString()) {
                return { ...p.toObject(), chequeStatus: 'Bounced', creditUpdated: false };
              }
              return p;
            });
            order.paymentStatus = 'Partial';
            await order.save();
          }
        }
      } catch (error) {
        console.error(`❌ Error reversing credit for bounced cheque ${cheque.chequeNumber}:`, error);
      }
    }
  }
  // ========== END COUNTER SALE CHEQUE CREDIT UPDATE ==========

  // ========== UNIVERSAL CHEQUE CREDIT UPDATE ==========
  // When ANY cheque is CLEARED (regardless of source), update credit ledger
  // This handles: Direct Collection, Credit Recovery, Bounce Recovery, Manual Entry
  console.log('🔍 [UNIVERSAL CREDIT CHECK] Checking conditions:');
  console.log('  - status === Cleared:', status === 'Cleared');
  console.log('  - !creditUpdated:', !cheque.creditUpdated);
  console.log('  - NOT Counter Sale:', cheque.createdFrom !== 'Counter Sale');
  console.log('  - Has shopType:', !!cheque.shopType);
  console.log('  - All conditions met:', status === 'Cleared' && !cheque.creditUpdated && cheque.createdFrom !== 'Counter Sale');
  
  // Process ALL cheques EXCEPT Counter Sale (which is handled separately above)
  if (status === 'Cleared' && !cheque.creditUpdated && cheque.createdFrom !== 'Counter Sale') {
    console.log('✅ [UNIVERSAL CREDIT] Conditions matched! Processing credit update...');
    console.log('  - Cheque Source:', cheque.source);
    console.log('  - Cheque CreatedFrom:', cheque.createdFrom);
    
    const partyType = cheque.shopType; // 'Retailer' or 'Wholesaler'
    const partyId = cheque.retailerId || cheque.wholesalerId;
    
    if (partyType && partyId) {
      try {
        // Add payment to credit management - this reduces outstanding balance
        const updatedCreditRecord = await creditService.addCreditTransaction(
          partyType,
          partyId,
          {
            transactionType: 'Payment Received',
            amount: cheque.amount,
            paymentMethod: 'Cheque',
            chequeId: cheque._id,
            remarks: `Cheque ${cheque.chequeNumber} Cleared - ${cheque.source || cheque.createdFrom} Payment`
          },
          userId
        );
        
        // Mark cheque as credit updated
        cheque.creditUpdated = true;
        cheque.creditManagementId = updatedCreditRecord?._id;
        
        console.log(`✅ Cheque ${cheque.chequeNumber} (${cheque.source || cheque.createdFrom}) cleared - Outstanding credit reduced for ${partyType}`);
      } catch (error) {
        console.error(`❌ Error updating credit for cheque ${cheque.chequeNumber}:`, error);
        // Continue with status update even if credit update fails
      }
    } else {
      console.log(`⚠️ Cheque ${cheque.chequeNumber} cleared but no partyType/partyId - Skipping credit update`);
    }
  }

  // When ANY cheque BOUNCES after being cleared, reverse the credit payment
  if (status === 'Bounced' && cheque.creditUpdated && cheque.createdFrom !== 'Counter Sale') {
    console.log('⚠️ [UNIVERSAL CREDIT REVERSAL] Cheque bouncing after being cleared...');
    const partyType = cheque.shopType;
    const partyId = cheque.retailerId || cheque.wholesalerId;
    
    if (partyType && partyId) {
      try {
        // Add adjustment to reverse the payment (increases outstanding credit back)
        await creditService.addCreditTransaction(
          partyType,
          partyId,
          {
            transactionType: 'Credit Adjustment',
            amount: cheque.amount,
            paymentMethod: 'Cheque',
            chequeId: cheque._id,
            remarks: `Cheque ${cheque.chequeNumber} BOUNCED - Reversing ${cheque.source || cheque.createdFrom} Payment`
          },
          userId
        );
        
        cheque.creditUpdated = false; // Reset so it can be cleared again if re-deposited
        
        console.log(`⚠️ Cheque ${cheque.chequeNumber} (${cheque.source || cheque.createdFrom}) bounced - Credit payment reversed for ${partyType}`);
      } catch (error) {
        console.error(`❌ Error reversing credit for bounced cheque ${cheque.chequeNumber}:`, error);
      }
    }
  }
  // ========== END UNIVERSAL CHEQUE CREDIT UPDATE ==========

  // Set modifier for pre-save hook
  cheque.modifiedBy = userId;
  cheque.statusChangeRemarks = remarks;
  cheque.status = status;
  
  if (status === 'Bounced') {
    cheque.bounceReason = remarks;
    // Initialize recovery tracking for bounced cheques
    if (!cheque.totalRecovered) cheque.totalRecovered = 0;
    if (!cheque.outstandingAmount) cheque.outstandingAmount = cheque.amount;
  }

  await cheque.save();
  return cheque;
};

/**
 * Update cheque data (for bounce recovery tracking)
 */
export const updateCheque = async (chequeId, updateData) => {
  const cheque = await ChequeManagement.findByIdAndUpdate(
    chequeId,
    { $set: updateData },
    { new: true, runValidators: true }
  );
  
  if (!cheque) {
    throw new Error('Cheque not found');
  }

  return cheque;
};

/**
 * Bulk update cheque status (for select all → mark cleared)
 */
export const bulkUpdateChequeStatus = async (chequeIds, status, userId, remarks = '') => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const results = {
      success: 0,
      failed: 0,
      errors: []
    };

    console.log(`🔄 Processing ${chequeIds.length} cheques for bulk update...`);

    for (const chequeId of chequeIds) {
      try {
        console.log(`  Processing cheque: ${chequeId}`);
        await updateChequeStatus(chequeId, status, userId, remarks);
        results.success++;
        console.log(`  ✅ Success`);
      } catch (error) {
        results.failed++;
        results.errors.push({
          chequeId,
          error: error.message
        });
        console.log(`  ❌ Failed: ${error.message}`);
      }
    }

    await session.commitTransaction();
    console.log(`📊 Bulk update complete: ${results.success} success, ${results.failed} failed`);
    return results;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Create new cheque entry
 */
export const createCheque = async (chequeData) => {
  // Verify sale exists if saleId provided
  if (chequeData.saleId) {
    const sale = await Sale.findById(chequeData.saleId);
    if (!sale) {
      throw new Error('Sale not found');
    }
  }

  // Check for duplicate: same cheque number + same collection
  if (chequeData.collectionId && chequeData.chequeNumber) {
    const existingCheque = await ChequeManagement.findOne({
      collectionId: chequeData.collectionId,
      chequeNumber: chequeData.chequeNumber
    });
    
    if (existingCheque) {
      console.log(`⚠️ Cheque ${chequeData.chequeNumber} already exists for this collection`);
      // Return existing cheque instead of creating duplicate
      return existingCheque;
    }
  }

  const cheque = await ChequeManagement.create(chequeData);
  console.log(`✅ Created new cheque: ${cheque.chequeNumber} (${cheque.source})`);
  return cheque;
};

/**
 * Get cheque by ID
 */
export const getChequeById = async (chequeId) => {
  const cheque = await ChequeManagement.findById(chequeId)
    .populate('retailerId', 'name phone address route')
    .populate('driverId', 'name phone vehicleNumber')
    .populate('saleId')
    .populate({
      path: 'statusHistory.changedBy',
      select: 'name'
    });

  if (!cheque) {
    throw new Error('Cheque not found');
  }

  return cheque;
};

/**
 * Delete cheque (admin only)
 */
export const deleteCheque = async (chequeId) => {
  const cheque = await ChequeManagement.findById(chequeId);
  
  if (!cheque) {
    throw new Error('Cheque not found');
  }

  if (cheque.status === 'Cleared') {
    throw new Error('Cannot delete cleared cheque');
  }

  await cheque.deleteOne();
  return { message: 'Cheque deleted successfully' };
};

/**
 * Get cheque statistics for dashboard
 */
export const getChequeStats = async () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const thisMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);

  const [todayStats, monthStats, pendingStats, bouncedStats] = await Promise.all([
    // Today's cheques
    ChequeManagement.aggregate([
      {
        $match: {
          depositDate: { $gte: today }
        }
      },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          amount: { $sum: '$amount' }
        }
      }
    ]),
    
    // This month
    ChequeManagement.aggregate([
      {
        $match: {
          depositDate: { $gte: thisMonth }
        }
      },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          amount: { $sum: '$amount' }
        }
      }
    ]),
    
    // Pending cheques
    ChequeManagement.aggregate([
      {
        $match: { status: { $in: ['Pending', 'Deposited'] } }
      },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          amount: { $sum: '$amount' }
        }
      }
    ]),
    
    // Bounced cheques (all time)
    ChequeManagement.aggregate([
      {
        $match: { status: 'Bounced' }
      },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          amount: { $sum: '$amount' }
        }
      }
    ])
  ]);

  return {
    today: todayStats,
    thisMonth: monthStats,
    pending: pendingStats[0] || { count: 0, amount: 0 },
    bounced: bouncedStats[0] || { count: 0, amount: 0 }
  };
};
