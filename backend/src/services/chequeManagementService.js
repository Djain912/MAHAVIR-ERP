/**
 * Cheque Management Service
 * Business logic for cheque tracking and status management
 */

import ChequeManagement from '../models/ChequeManagement.js';
import Sale from '../models/Sale.js';
import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';
import Driver from '../models/Driver.js';
import CashCollection from '../models/CashCollection.js';
import CounterSaleOrder from '../models/CounterSaleOrder.js';
import * as creditService from './creditManagementService.js';
import { createLedgerEntry } from './creditLedgerService.js';
import mongoose from 'mongoose';
import CreditLedger from '../models/CreditLedger.js';

const shouldCreateChequeLedgerEntry = async (chequeId, transactionType) => {
  // Strict guard: never create more than one CREDIT_RECEIVED ledger row per cheque.
  // Bounce rows may still be created to preserve reversal history.
  if (transactionType === 'CREDIT_RECEIVED') {
    const existingClearEntry = await CreditLedger.findOne({
      chequeId,
      transactionType: 'CREDIT_RECEIVED'
    })
      .select('_id')
      .lean();

    return !existingClearEntry;
  }

  const latestChequeLedger = await CreditLedger.findOne({
    chequeId,
    transactionType: { $in: ['CREDIT_RECEIVED', 'CHEQUE_BOUNCE'] }
  })
    .sort({ createdAt: -1 })
    .select('transactionType')
    .lean();

  // Prevent duplicate consecutive entries for the same cheque.
  // Allows valid alternation: clear -> bounce -> clear -> bounce.
  return !latestChequeLedger || latestChequeLedger.transactionType !== transactionType;
};

const hasInvoiceLevelChequeReceiptForParty = async (cheque) => {
  const partyId = cheque?.retailerId || cheque?.wholesalerId;
  const chequeNumber = String(cheque?.chequeNumber || '').trim();
  if (!partyId || !chequeNumber) return false;

  const existing = await CreditLedger.findOne({
    customerId: partyId,
    transactionType: 'CREDIT_RECEIVED',
    paymentMode: 'CHEQUE',
    chequeNumber
  })
    .select('_id')
    .lean();

  return !!existing;
};

const isSettlementDirectCollectionCheque = (cheque) => {
  return cheque?.source === 'Direct Collection' && cheque?.createdFrom === 'Cash Collection Auto-Sync';
};

const isBounceRecoveryChequeForPartyLedger = (cheque) => {
  const createdFrom = String(cheque?.createdFrom || '').toLowerCase();
  const source = String(cheque?.source || '').toLowerCase();

  return Boolean(
    cheque?.isRecoveryCheque ||
    source === 'bounce recovery' ||
    createdFrom.includes('bounce recovery') ||
    createdFrom === 'recovery cheque re-bounce'
  );
};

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
        }).select('_id').lean();
        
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
    customerName,
    driverId,
    chequeNumber,
    amount,
    amountMin,
    amountMax,
    statusDateFrom,
    statusDateTo,
    depositedDateFrom,
    depositedDateTo,
    parentChequeId,
    isRecoveryCheque,
    excludeBounced,
    source,
    page = 1,
    limit = 50,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = filters;

  // Build query
  const query = {};

  // Filter by parent cheque (for recovery cheques)
  if (parentChequeId) {
    query.parentChequeId = parentChequeId;
  }
  
  // Filter by recovery cheque flag
  if (isRecoveryCheque !== undefined) {
    query.isRecoveryCheque = isRecoveryCheque === 'true' || isRecoveryCheque === true;
  }

  // Filter by source
  if (source) {
    query.source = source;
  }

  // By default, exclude bounced cheques from All Cheques list
  // They have their own dedicated Bounce tab. Recovery cheques ARE included as normal cheques.
  // Exclude: 1) currently Bounced, 2) cheques that were ever bounced (bouncedAt set) - even if later cleared
  if ((filters.excludeBounced === true || filters.excludeBounced === 'true') && !status) {
    query.$and = query.$and || [];
    query.$and.push({ status: { $ne: 'Bounced' } });  // exclude currently bounced
    query.$and.push({ bouncedAt: { $exists: false } }); // exclude ever-bounced (bounced then cleared)
  }

  // EXCLUDE CASH ENTRIES: Don't show cash recovery entries as cheques
  // Cash recoveries have bounceRecoveryMethod: 'Cash' and are not actual cheques
  // Only exclude when not specifically querying for recovery cheques by source/flag
  if (!source && !isRecoveryCheque) {
    query.bounceRecoveryMethod = { $ne: 'Cash' };
  }

  if (startDate || endDate) {
    query.depositDate = {};
    if (startDate) query.depositDate.$gte = new Date(startDate);
    if (endDate) query.depositDate.$lte = new Date(endDate);
  }

  // Filter by submit date (createdAt = when the cheque was submitted/created in the system)
  const { submitStartDate, submitEndDate } = filters;
  if (submitStartDate || submitEndDate) {
    query.createdAt = {};
    if (submitStartDate) query.createdAt.$gte = new Date(submitStartDate);
    if (submitEndDate) {
      const end = new Date(submitEndDate);
      end.setHours(23, 59, 59, 999);
      query.createdAt.$lte = end;
    }
  }

  if (status) {
    if (Array.isArray(status)) {
      query.status = { $in: status };
    } else {
      query.status = status;
    }
  }

  if (statusDateFrom || statusDateTo) {
    const buildDateRange = () => {
      const range = {};
      if (statusDateFrom) range.$gte = new Date(statusDateFrom);
      if (statusDateTo) {
        const end = new Date(statusDateTo);
        end.setHours(23, 59, 59, 999);
        range.$lte = end;
      }
      return range;
    };

    const dateRange = buildDateRange();
    if (status === 'Deposited') {
      query.depositedAt = dateRange;
    } else if (status === 'Cleared') {
      query.clearedAt = dateRange;
    } else {
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { depositedAt: dateRange },
          { clearedAt: dateRange }
        ]
      });
    }
  }

  // Filter by deposited date (independent filter for deposited cheques)
  if (depositedDateFrom || depositedDateTo) {
    query.depositedAt = query.depositedAt || {};
    if (depositedDateFrom) query.depositedAt.$gte = new Date(depositedDateFrom);
    if (depositedDateTo) {
      const end = new Date(depositedDateTo);
      end.setHours(23, 59, 59, 999);
      query.depositedAt.$lte = end;
    }
  }

  if (bankName) {
    query.bankName = new RegExp(bankName, 'i');
  }

  if (retailerId) query.retailerId = retailerId;
  if (driverId) query.driverId = driverId;

  if (customerName && customerName.trim()) {
    const searchRegex = new RegExp(customerName.trim(), 'i');
    const [matchedRetailers, matchedWholesalers] = await Promise.all([
      Retailer.find({ $or: [{ name: searchRegex }, { shopName: searchRegex }] }).select('_id').lean(),
      Wholesaler.find({ $or: [{ name: searchRegex }, { businessName: searchRegex }] }).select('_id').lean()
    ]);

    const retailerIds = matchedRetailers.map(r => r._id);
    const wholesalerIds = matchedWholesalers.map(w => w._id);

    query.$and = query.$and || [];
    query.$and.push({
      $or: [
        { retailerName: searchRegex },
        { retailerId: { $in: retailerIds } },
        { wholesalerId: { $in: wholesalerIds } }
      ]
    });
  }

  if (chequeNumber) {
    query.chequeNumber = new RegExp(chequeNumber, 'i');
  }

  if (amount !== undefined && amount !== null && amount !== '') {
    const parsedAmount = parseFloat(amount);
    if (!isNaN(parsedAmount)) {
      query.amount = parsedAmount;
    }
  }

  // Amount range filter
  if ((amountMin || amountMax) && query.amount === undefined) {
    query.amount = {};
    if (amountMin) query.amount.$gte = parseFloat(amountMin);
    if (amountMax) query.amount.$lte = parseFloat(amountMax);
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
      .populate({
        path: 'collectionId',
        select: 'driverId driverName',
        populate: {
          path: 'driverId',
          select: 'name phone'
        }
      })
      .sort(sortOptions)
      .skip(skip)
      .limit(limit)
      .lean(),
    ChequeManagement.countDocuments(query)
  ]);

  // Find cheques that still have no driver info after populate
  const missingDriverInAll = cheques.filter(c => {
    return !(c.driverId || (c.collectionId && (c.collectionId.driverId || c.collectionId.driverName)));
  });

  const allChequeDriverMap = {};
  if (missingDriverInAll.length > 0) {
    const missingNums = [...new Set(missingDriverInAll.map(c => c.chequeNumber).filter(Boolean))];
    if (missingNums.length > 0) {
      const matchingCols = await CashCollection.find({
        $or: [
          { 'creditReceived.cheques.chequeNumber': { $in: missingNums } },
          { 'bounceReceived.cheques.chequeNumber': { $in: missingNums } },
          { 'chequeAllocations.chequeNumber': { $in: missingNums } },
          { 'bounceReceivedAllocations.chequeNumber': { $in: missingNums } }
        ]
      })
        .select('driverId driverName creditReceived bounceReceived chequeAllocations bounceReceivedAllocations')
        .populate('driverId', 'name phone')
        .lean();

      for (const col of matchingCols) {
        const colDriver = col.driverId;
        const colDriverName = col.driverName || colDriver?.name || '';

        for (const chq of (col.creditReceived?.cheques || [])) {
          if (chq.chequeNumber && missingNums.includes(chq.chequeNumber)) {
            allChequeDriverMap[chq.chequeNumber] = { driverId: colDriver, driverName: colDriverName };
          }
        }
        for (const chq of (col.bounceReceived?.cheques || [])) {
          if (chq.chequeNumber && missingNums.includes(chq.chequeNumber)) {
            allChequeDriverMap[chq.chequeNumber] = { driverId: colDriver, driverName: colDriverName };
          }
        }
        for (const alloc of (col.chequeAllocations || [])) {
          if (alloc.chequeNumber && missingNums.includes(alloc.chequeNumber)) {
            allChequeDriverMap[alloc.chequeNumber] = { driverId: colDriver, driverName: colDriverName };
          }
        }
        for (const alloc of (col.bounceReceivedAllocations || [])) {
          if (alloc.chequeNumber && missingNums.includes(alloc.chequeNumber)) {
            allChequeDriverMap[alloc.chequeNumber] = { driverId: colDriver, driverName: colDriverName };
          }
        }
      }
    }
  }

  const enrichedCheques = cheques.map(cheque => {
    // 1. Direct driverId on the cheque record
    let driverId = cheque.driverId;
    let driverName = cheque.driverName;

    // 2. Linked collectionId's driver
    if (!driverId && cheque.collectionId) {
      driverId = cheque.collectionId.driverId;
      driverName = cheque.collectionId.driverName || cheque.collectionId.driverId?.name || driverName;
    }

    // 3. CashCollection lookup by cheque number
    if (!driverId && !driverName && cheque.chequeNumber && allChequeDriverMap[cheque.chequeNumber]) {
      const found = allChequeDriverMap[cheque.chequeNumber];
      driverId = found.driverId;
      driverName = found.driverName || found.driverId?.name || '';
    }

    return {
      ...cheque,
      driverId,
      driverName
    };
  });

  return {
    cheques: enrichedCheques,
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
export const updateChequeStatus = async (chequeId, status, userId, remarks = '', customBounceFine = undefined, statusDate = undefined) => {
  const creditWarnings = []; // Collect non-fatal credit/ledger update warnings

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
      // This parent cycle is closed once a re-bounce creates a new top-level cycle.
      // Parent should not continue showing outstanding in the UI tree.
      const bounceFine = Number(parentCheque.bounceFine || 0);
      const totalAmountWithFine = Number(parentCheque.amount || 0) + bounceFine;

      await ChequeManagement.findByIdAndUpdate(parentCheque._id, {
        $set: {
          totalRecovered: totalAmountWithFine,
          outstandingAmount: 0,
          status: 'Bounced'
        }
      });

      console.log(`🔄 Recovery cheque ${cheque.chequeNumber} bounced - Closed parent cycle ${parentCheque.chequeNumber} with outstanding ₹0`);
    }

    // Create a fresh top-level bounced cheque entry for second-bounce cycle.
    // The current recovery cheque row is treated as closed history.
    const reboundDate = statusDate ? new Date(statusDate) : new Date();
    if (isNaN(reboundDate.getTime())) {
      throw new Error('Invalid statusDate');
    }

    await ChequeManagement.create({
      chequeNumber: cheque.chequeNumber,
      amount: cheque.amount,
      depositDate: reboundDate,
      bankName: cheque.bankName,
      retailerId: cheque.retailerId,
      wholesalerId: cheque.wholesalerId,
      retailerName: cheque.retailerName,
      shopType: cheque.shopType,
      driverId: cheque.driverId,
      collectionId: cheque.collectionId,
      source: 'Manual Entry',
      autoCreated: true,
      createdFrom: 'Recovery Cheque Re-Bounce',
      status: 'Bounced',
      bouncedAt: reboundDate,
      bouncedBy: userId,
      bounceReason: remarks || 'Recovery cheque bounced again',
      bounceFine: (customBounceFine !== undefined && !isNaN(customBounceFine)) ? customBounceFine : 590,
      totalRecovered: 0,
      outstandingAmount: (cheque.amount || 0) + ((customBounceFine !== undefined && !isNaN(customBounceFine)) ? customBounceFine : 590),
      // Keep link for audit, but keep it out of recovery-tree rendering rules.
      parentChequeId: cheque._id,
      isRecoveryCheque: false,
      remarks: `Auto-created from re-bounced recovery cheque ${cheque.chequeNumber}`
    });

    // Close current recovery cheque row so outstanding is shown as zero in tree.
    cheque.outstandingAmount = 0;
    cheque.bounceFine = 0;
    cheque.totalRecovered = cheque.recoveryAmount || cheque.amount || 0;
  }

  // REVERSE: If this recovery cheque was bounced and is now being cleared
  // Add its amount back to parent's totalRecovered
  if (status === 'Cleared' && cheque.status === 'Bounced' && cheque.isRecoveryCheque && cheque.parentChequeId && cheque.bounceRecoveryMethod === 'Cheque') {
    const parentCheque = await ChequeManagement.findById(cheque.parentChequeId);
    
    if (parentCheque) {
      // Add this recovery amount back to parent's totalRecovered
      const newTotalRecovered = (parentCheque.totalRecovered || 0) + cheque.recoveryAmount;
      
      // Include bounce fine in outstanding calculation
      const bounceFine = parentCheque.bounceFine || 0;
      const totalAmountWithFine = parentCheque.amount + bounceFine;
      const newOutstanding = Math.max(0, totalAmountWithFine - newTotalRecovered);
      
      await ChequeManagement.findByIdAndUpdate(parentCheque._id, {
        $set: {
          totalRecovered: newTotalRecovered,
          outstandingAmount: newOutstanding,
          status: newOutstanding === 0 ? 'Cleared' : 'Bounced'
        }
      });
      
      console.log(`✅ Recovery cheque ${cheque.chequeNumber} cleared - Added ₹${cheque.recoveryAmount} to parent's recovered amount (fine: ₹${bounceFine})`);
    }
  }

  // ========== COUNTER SALE CHEQUE CREDIT UPDATE ==========
  // When cheque from Counter Sale is CLEARED, update credit management AND ledger
  if (status === 'Cleared' && !cheque.creditUpdated && cheque.createdFrom === 'Counter Sale') {
    const partyType = cheque.shopType; // 'Retailer' or 'Wholesaler'
    const partyId = cheque.retailerId || cheque.wholesalerId;
    const shouldCreateCounterSaleCreditReceived = await shouldCreateChequeLedgerEntry(cheque._id, 'CREDIT_RECEIVED');
    const hasInvoiceChequeReceipt = await hasInvoiceLevelChequeReceiptForParty(cheque);
    
    if (partyType && partyId) {
      try {
        // If a same-cheque CREDIT_RECEIVED already exists, skip duplicate clear posting.
        // This prevents duplicate party-ledger rows when payment was already recorded at receipt time.
        if (!shouldCreateCounterSaleCreditReceived || hasInvoiceChequeReceipt) {
          console.warn(`⚠️ Skipping duplicate Counter Sale clear posting for cheque ${cheque.chequeNumber}`);
          cheque.creditUpdated = true;
        } else {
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
          
          // ✅ CREATE CREDIT LEDGER ENTRY for cleared cheque
          try {
            const order = cheque.counterSaleOrderId ? await CounterSaleOrder.findById(cheque.counterSaleOrderId) : null;
            await createLedgerEntry({
              customerId: partyId,
              customerName: cheque.retailerName || 'Unknown',
              customerType: partyType,
              transactionType: 'CREDIT_RECEIVED',
              amount: -cheque.amount, // Negative = credit received (reduces outstanding)
              invoiceNumber: order?.orderNumber || `CHQ-${cheque.chequeNumber}`,
              invoiceDate: new Date(),
              paymentMode: 'CHEQUE',
              chequeId: cheque._id,
              chequeNumber: cheque.chequeNumber,
              bankName: cheque.bankName,
              source: 'COUNTER_SALE',
              description: `Cheque ${cheque.chequeNumber} Cleared - Counter Sale Payment`,
              createdBy: userId
            });
            console.log(`✅ Credit ledger entry created for cleared cheque ${cheque.chequeNumber}`);
          } catch (ledgerError) {
            console.error(`❌ Failed to create ledger entry for cheque ${cheque.chequeNumber}:`, ledgerError);
            // Continue - credit management already updated
          }
          
          // Mark cheque as credit updated
          cheque.creditUpdated = true;
          cheque.creditManagementId = updatedCreditRecord?._id;
        }
        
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
        creditWarnings.push(`Credit update failed for cleared cheque ${cheque.chequeNumber}: ${error.message}`);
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
        
        // ✅ CREATE CREDIT LEDGER ENTRY for cheque bounce (reversal)
        try {
          const order = cheque.counterSaleOrderId ? await CounterSaleOrder.findById(cheque.counterSaleOrderId) : null;
          const shouldCreate = await shouldCreateChequeLedgerEntry(cheque._id, 'CHEQUE_BOUNCE');
          if (!shouldCreate) {
            console.warn(`⚠️ Skipping duplicate bounce ledger entry for cheque ${cheque.chequeNumber}`);
          } else {
            await createLedgerEntry({
              customerId: partyId,
              customerName: cheque.retailerName || 'Unknown',
              customerType: partyType,
              transactionType: 'CHEQUE_BOUNCE',
              amount: cheque.amount, // Positive = increases outstanding
              invoiceNumber: order?.orderNumber || `CHQ-${cheque.chequeNumber}`,
              invoiceDate: new Date(),
              paymentMode: 'CHEQUE',
              chequeId: cheque._id,
              chequeNumber: cheque.chequeNumber,
              bankName: cheque.bankName,
              source: 'COUNTER_SALE',
              description: `Cheque ${cheque.chequeNumber} BOUNCED - Reversing Counter Sale Payment`,
              createdBy: userId
            });
            console.log(`⚠️ Credit ledger entry created for bounced cheque ${cheque.chequeNumber}`);
          }
        } catch (ledgerError) {
          console.error(`❌ Failed to create ledger entry for bounced cheque ${cheque.chequeNumber}:`, ledgerError);
        }
        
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
        creditWarnings.push(`Credit reversal failed for bounced cheque ${cheque.chequeNumber}: ${error.message}`);
      }
    }
  }
  // ========== END COUNTER SALE CHEQUE CREDIT UPDATE ==========

  // ========== UNIVERSAL CHEQUE CREDIT UPDATE ==========
  // When ANY cheque is CLEARED (regardless of source), update credit ledger
  // This handles: Direct Collection, Credit Recovery, Bounce Recovery, Manual Entry
  const shouldSyncPartyCredit =
    !isSettlementDirectCollectionCheque(cheque) &&
    !isBounceRecoveryChequeForPartyLedger(cheque);

  console.log('🔍 [UNIVERSAL CREDIT CHECK] Checking conditions:');
  console.log('  - status === Cleared:', status === 'Cleared');
  console.log('  - !creditUpdated:', !cheque.creditUpdated);
  console.log('  - NOT Counter Sale:', cheque.createdFrom !== 'Counter Sale');
  console.log('  - NOT Settlement Direct Collection:', shouldSyncPartyCredit);
  console.log('  - Has shopType:', !!cheque.shopType);
  console.log('  - All conditions met:', status === 'Cleared' && !cheque.creditUpdated && cheque.createdFrom !== 'Counter Sale' && shouldSyncPartyCredit);
  
  // Process ALL cheques EXCEPT Counter Sale (which is handled separately above)
  if (status === 'Cleared' && !cheque.creditUpdated && cheque.createdFrom !== 'Counter Sale' && shouldSyncPartyCredit) {
    console.log('✅ [UNIVERSAL CREDIT] Conditions matched! Processing credit update...');
    console.log('  - Cheque Source:', cheque.source);
    console.log('  - Cheque CreatedFrom:', cheque.createdFrom);
    const shouldCreateUniversalCreditReceived = await shouldCreateChequeLedgerEntry(cheque._id, 'CREDIT_RECEIVED');
    const hasInvoiceChequeReceipt = await hasInvoiceLevelChequeReceiptForParty(cheque);
    
    const partyType = cheque.shopType; // 'Retailer' or 'Wholesaler'
    const partyId = cheque.retailerId || cheque.wholesalerId;
    
    if (partyType && partyId) {
      try {
        // Skip duplicate clear posting for same cheque when CREDIT_RECEIVED already exists.
        if (!shouldCreateUniversalCreditReceived || hasInvoiceChequeReceipt) {
          console.warn(`⚠️ Skipping duplicate clear posting for cheque ${cheque.chequeNumber}`);
          cheque.creditUpdated = true;
          console.log(`✅ Cheque ${cheque.chequeNumber} already posted earlier; no new ledger/credit entry created`);
        } else {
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
          
          // ✅ CREATE CREDIT LEDGER ENTRY for cleared cheque (universal)
          try {
            await createLedgerEntry({
              customerId: partyId,
              customerName: cheque.retailerName || 'Unknown',
              customerType: partyType,
              transactionType: 'CREDIT_RECEIVED',
              amount: -cheque.amount, // Negative = credit received (reduces outstanding)
              invoiceNumber: `CHQ-${cheque.chequeNumber}`,
              invoiceDate: new Date(),
              paymentMode: 'CHEQUE',
              chequeId: cheque._id,
              chequeNumber: cheque.chequeNumber,
              bankName: cheque.bankName,
              source: cheque.source || cheque.createdFrom || 'DIRECT_COLLECTION',
              description: `Cheque ${cheque.chequeNumber} Cleared - ${cheque.source || cheque.createdFrom} Payment`,
              createdBy: userId
            });
            console.log(`✅ Credit ledger entry created for cleared cheque ${cheque.chequeNumber}`);
          } catch (ledgerError) {
            console.error(`❌ Failed to create ledger entry for cheque ${cheque.chequeNumber}:`, ledgerError);
          }
          
          // Mark cheque as credit updated
          cheque.creditUpdated = true;
          cheque.creditManagementId = updatedCreditRecord?._id;
        }
        
        console.log(`✅ Cheque ${cheque.chequeNumber} (${cheque.source || cheque.createdFrom}) cleared - Outstanding credit reduced for ${partyType}`);
      } catch (error) {
        console.error(`❌ Error updating credit for cheque ${cheque.chequeNumber}:`, error);
        creditWarnings.push(`Credit update failed for cleared cheque ${cheque.chequeNumber}: ${error.message}`);
      }
    } else {
      console.log(`⚠️ Cheque ${cheque.chequeNumber} cleared but no partyType/partyId - Skipping credit update`);
    }
  }

  // When ANY cheque BOUNCES after being cleared, reverse the credit payment
  if (status === 'Bounced' && cheque.creditUpdated && cheque.createdFrom !== 'Counter Sale' && shouldSyncPartyCredit) {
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
        
        // ✅ CREATE CREDIT LEDGER ENTRY for cheque bounce (universal)
        try {
          const shouldCreate = await shouldCreateChequeLedgerEntry(cheque._id, 'CHEQUE_BOUNCE');
          if (!shouldCreate) {
            console.warn(`⚠️ Skipping duplicate bounce ledger entry for cheque ${cheque.chequeNumber}`);
          } else {
            await createLedgerEntry({
              customerId: partyId,
              customerName: cheque.retailerName || 'Unknown',
              customerType: partyType,
              transactionType: 'CHEQUE_BOUNCE',
              amount: cheque.amount, // Positive = increases outstanding
              invoiceNumber: `CHQ-${cheque.chequeNumber}`,
              invoiceDate: new Date(),
              paymentMode: 'CHEQUE',
              chequeId: cheque._id,
              chequeNumber: cheque.chequeNumber,
              bankName: cheque.bankName,
              source: cheque.source || cheque.createdFrom || 'DIRECT_COLLECTION',
              description: `Cheque ${cheque.chequeNumber} BOUNCED - Reversing ${cheque.source || cheque.createdFrom} Payment`,
              createdBy: userId
            });
            console.log(`⚠️ Credit ledger entry created for bounced cheque ${cheque.chequeNumber}`);
          }
        } catch (ledgerError) {
          console.error(`❌ Failed to create ledger entry for bounced cheque ${cheque.chequeNumber}:`, ledgerError);
        }
        
        cheque.creditUpdated = false; // Reset so it can be cleared again if re-deposited
        
        console.log(`⚠️ Cheque ${cheque.chequeNumber} (${cheque.source || cheque.createdFrom}) bounced - Credit payment reversed for ${partyType}`);
      } catch (error) {
        console.error(`❌ Error reversing credit for bounced cheque ${cheque.chequeNumber}:`, error);
        creditWarnings.push(`Credit reversal failed for bounced cheque ${cheque.chequeNumber}: ${error.message}`);
      }
    }
  }
  // ========== END UNIVERSAL CHEQUE CREDIT UPDATE ==========

  // Set modifier for pre-save hook
  cheque.modifiedBy = userId;
  cheque.statusChangeRemarks = remarks;
  cheque.status = status;

  if (statusDate && (status === 'Deposited' || status === 'Cleared')) {
    const parsedStatusDate = new Date(statusDate);
    if (isNaN(parsedStatusDate.getTime())) {
      throw new Error('Invalid statusDate');
    }

    cheque._statusChangeDate = parsedStatusDate;
    if (status === 'Deposited') {
      cheque.depositedAt = parsedStatusDate;
    }
    if (status === 'Cleared') {
      cheque.clearedAt = parsedStatusDate;
    }
  }
  
  // ========== BOUNCE FINE: custom or default ₹590 ==========
  const BOUNCE_FINE = (customBounceFine !== undefined && !isNaN(customBounceFine)) ? customBounceFine : 590;
  
  if (status === 'Bounced') {
    cheque.bounceReason = remarks;
    const isRebouncedRecoveryCheque = cheque.isRecoveryCheque && cheque.parentChequeId && cheque.bounceRecoveryMethod === 'Cheque';
    if (isRebouncedRecoveryCheque) {
      // For re-bounced recovery cheques, this row is closed and a fresh top-level
      // bounced entry is created above for next recovery cycle.
      cheque.outstandingAmount = 0;
      cheque.bounceFine = 0;
      cheque.totalRecovered = cheque.recoveryAmount || cheque.amount || 0;
      console.log(`🔁 [RE-BOUNCE CLOSE] Recovery cheque ${cheque.chequeNumber} marked bounced with outstanding ₹0`);
    } else {
      // Initialize recovery tracking for bounced cheques
      if (!cheque.totalRecovered) cheque.totalRecovered = 0;
      // Add bounce fine to the outstanding amount
      // Outstanding = Original Amount + Bounce Fine
      cheque.outstandingAmount = (cheque.amount || 0) + BOUNCE_FINE;
      cheque.bounceFine = BOUNCE_FINE; // Store the fine for reference
      console.log(`💰 [BOUNCE FINE] Cheque ${cheque.chequeNumber}: Original ₹${cheque.amount} + Fine ₹${BOUNCE_FINE} = Outstanding ₹${cheque.outstandingAmount}`);
    }

    // ✅ Persist driverName as a plain string so it always shows in Bounced tab
    // without requiring an expensive CashCollection lookup on every read
    if (!cheque.driverName && cheque.driverId) {
      try {
        // driverId may already be a populated object (if fetched with populate) or just an ObjectId
        if (typeof cheque.driverId === 'object' && cheque.driverId.name) {
          cheque.driverName = cheque.driverId.name;
        } else {
          // Look up the driver document
          const driverDoc = await Driver.findById(cheque.driverId).select('name').lean();
          if (driverDoc?.name) cheque.driverName = driverDoc.name;
        }
      } catch (e) {
        console.warn(`⚠️ Could not resolve driver name for cheque ${cheque.chequeNumber}:`, e.message);
      }
    }

    // If still no driverName, try the linked CashCollection
    if (!cheque.driverName && cheque.collectionId) {
      try {
        const col = await CashCollection.findById(cheque.collectionId)
          .select('driverId driverName')
          .populate('driverId', 'name')
          .lean();
        if (col) {
          cheque.driverName = col.driverName || col.driverId?.name || '';
          // Also save the driverId reference if still missing
          if (!cheque.driverId && col.driverId) {
            cheque.driverId = col.driverId._id || col.driverId;
          }
        }
      } catch (e) {
        console.warn(`⚠️ Could not resolve driver from collection for cheque ${cheque.chequeNumber}:`, e.message);
      }
    }
  }

  await cheque.save();

  // Attach warnings to result so controllers can relay them
  const result = cheque.toObject();
  if (creditWarnings.length > 0) {
    console.warn(`⚠️ Cheque ${cheque.chequeNumber} status updated to ${status} with ${creditWarnings.length} credit warning(s):`, creditWarnings);
    result._creditWarnings = creditWarnings;
  }
  return result;
};

/**
 * Update cheque data (for bounce recovery tracking)
 */
export const updateCheque = async (chequeId, updateData) => {
  const cheque = await ChequeManagement.findById(chequeId);
  
  if (!cheque) {
    throw new Error('Cheque not found');
  }

  Object.entries(updateData || {}).forEach(([key, value]) => {
    cheque[key] = value;
  });

  const isBounceFineUpdated = Object.prototype.hasOwnProperty.call(updateData || {}, 'bounceFine');
  if (isBounceFineUpdated) {
    const parsedFine = Math.max(0, Number(updateData.bounceFine || 0));
    cheque.bounceFine = parsedFine;

    const isBouncedFlowCheque = cheque.status === 'Bounced' || cheque.status === 'Cleared' || !!cheque.bouncedAt;
    if (isBouncedFlowCheque) {
      const recovered = Math.max(0, Number(cheque.totalRecovered || 0));
      const outstanding = Math.max(0, (Number(cheque.amount || 0) + parsedFine) - recovered);
      cheque.outstandingAmount = outstanding;
      cheque.status = outstanding > 0 ? 'Bounced' : 'Cleared';
    }
  }

  await cheque.save();

  return cheque;
};

/**
 * Bulk update cheque status (for select all → mark cleared)
 */
export const bulkUpdateChequeStatus = async (chequeIds, status, userId, remarks = '', statusDate = undefined) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const results = {
      success: 0,
      failed: 0,
      errors: [],
      warnings: []
    };

    console.log(`🔄 Processing ${chequeIds.length} cheques for bulk update...`);

    for (const chequeId of chequeIds) {
      try {
        console.log(`  Processing cheque: ${chequeId}`);
        const result = await updateChequeStatus(chequeId, status, userId, remarks, undefined, statusDate);
        results.success++;
        // Collect any credit warnings from individual updates
        if (result._creditWarnings && result._creditWarnings.length > 0) {
          results.warnings.push(...result._creditWarnings);
        }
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
  // Normalize source values to schema enum
  const sourceMap = {
    Manual: 'Manual Entry',
    manual: 'Manual Entry',
    MANUAL: 'Manual Entry',
    manual_entry: 'Manual Entry',
    manualentry: 'Manual Entry'
  };
  if (chequeData.source && sourceMap[chequeData.source]) {
    chequeData.source = sourceMap[chequeData.source];
  }

  // Validate cheque number
  const chequeNum = String(chequeData.chequeNumber || '').trim();
  if (!chequeNum || /^0+$/.test(chequeNum)) {
    throw new Error('Invalid cheque number: cannot be empty or all zeros');
  }
  chequeData.chequeNumber = chequeNum;

  // Validate bankName
  if (!chequeData.bankName || !String(chequeData.bankName).trim()) {
    throw new Error('Bank name is required for cheque creation');
  }
  chequeData.bankName = String(chequeData.bankName).trim();

  // Validate amount > 0
  if (!chequeData.amount || chequeData.amount <= 0) {
    throw new Error('Cheque amount must be greater than 0');
  }

  // Validate depositDate
  if (chequeData.depositDate) {
    const parsed = new Date(chequeData.depositDate);
    if (isNaN(parsed.getTime())) {
      chequeData.depositDate = new Date();
    }
  }

  // Verify sale exists if saleId provided
  if (chequeData.saleId) {
    const sale = await Sale.findById(chequeData.saleId).select('_id').lean();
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

  // Check for duplicate recovery cheque: same cheque number + same parent
  if (chequeData.parentChequeId && chequeData.chequeNumber && chequeData.isRecoveryCheque) {
    const existingRecovery = await ChequeManagement.findOne({
      parentChequeId: chequeData.parentChequeId,
      chequeNumber: chequeData.chequeNumber,
      isRecoveryCheque: true
    });
    
    if (existingRecovery) {
      console.log(`⚠️ Recovery cheque ${chequeData.chequeNumber} already exists for parent ${chequeData.parentChequeId}`);
      return existingRecovery;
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
    })
    .populate({
      path: 'collectionId',
      select: 'driverId driverName',
      populate: {
        path: 'driverId',
        select: 'name phone'
      }
    })
    .lean();

  if (!cheque) {
    throw new Error('Cheque not found');
  }

  let driverId = cheque.driverId;
  let driverName = cheque.driverName;
  if (!driverId && cheque.collectionId) {
    driverId = cheque.collectionId.driverId;
    driverName = cheque.collectionId.driverName;
  }

  return {
    ...cheque,
    driverId,
    driverName
  };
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
 * Search bounced cheques for recovery
 * @param {string} searchTerm - Search term (cheque number, customer name, bank name)
 * @param {number} limit - Max results
 */
export const searchBouncedCheques = async (searchTerm, limit = 50, selectedIds = null) => {
  // Build base query - find bounced cheques EXCLUDING recovery cheques
  // Also include fully-recovered bounced cheques (status: Cleared but had bounceFine > 0)
  // Recovery cheques that bounce should appear nested under their parent, not as top-level entries
  const statusCondition = {
    $or: [
      { status: 'Bounced' },
      // Fully recovered bounced cheques - they have bounceFine and status changed to Cleared
      { status: 'Cleared', bounceFine: { $gt: 0 } }
    ]
  };

  let query = { 
    ...statusCondition,
    isRecoveryCheque: { $ne: true },
    source: { $ne: 'Bounce Recovery' }  // Also exclude by source for older records without flag
  };

  // If search term provided, add search condition
  if (searchTerm && searchTerm.trim()) {
    const searchRegex = new RegExp(searchTerm.trim(), 'i');
    const orConditions = [
      { chequeNumber: searchRegex },
      { bankName: searchRegex },
      { retailerName: searchRegex },
      { distributorName: searchRegex },
      { shopName: searchRegex }
    ];

    // If search term is numeric, also match by amount
    const numericSearch = parseFloat(searchTerm.trim());
    if (!isNaN(numericSearch) && numericSearch > 0) {
      orConditions.push({ amount: numericSearch });
    }

    query = {
      $and: [
        statusCondition,
        { isRecoveryCheque: { $ne: true } },
        { source: { $ne: 'Bounce Recovery' } },
        { $or: orConditions }
      ]
    };
  }
  
  console.log('[searchBouncedCheques] Search term:', searchTerm);

  // The selection report reuses the same party/driver enrichment as the UI,
  // but restricts the database read to exactly the requested bounce cases.
  if (selectedIds) query = { $and: [query, { _id: { $in: selectedIds } }] };

  const cheques = await ChequeManagement.find(query)
    .populate('retailerId', 'name shopName phone')
    .populate('wholesalerId', 'name phone')
    .populate('driverId', 'name phone')
    .populate({
      path: 'collectionId',
      select: 'driverId driverName',
      populate: {
        path: 'driverId',
        select: 'name phone'
      }
    })
    .sort({ bouncedAt: -1, depositDate: -1 })
    .limit(limit)
    .lean();

  console.log('[searchBouncedCheques] Found cheques:', cheques.length);

  // Find cheques that still have no driver info after populate
  // For these, we search CashCollection by cheque number to get the driver
  const missingDriverCheques = cheques.filter(c => {
    const hasDriver = !!(c.driverId || (c.collectionId && (c.collectionId.driverId || c.collectionId.driverName)));
    return !hasDriver;
  });

  // Batch-lookup CashCollections by cheque number for cheques without a driver
  const chequeNumberDriverMap = {};
  if (missingDriverCheques.length > 0) {
    const chequeNumbers = [...new Set(missingDriverCheques.map(c => c.chequeNumber).filter(Boolean))];
    console.log('[searchBouncedCheques] Looking up drivers from CashCollection for', chequeNumbers.length, 'cheques');

    // Find any CashCollection document that embeds one of these cheque numbers
    // CashCollection stores cheques in:
    //   creditReceived.cheques[] (object, not array)
    //   bounceReceived.cheques[] (object, not array)
    //   chequeAllocations[]
    //   bounceReceivedAllocations[]
    const matchingCollections = await CashCollection.find({
      $or: [
        { 'creditReceived.cheques.chequeNumber': { $in: chequeNumbers } },
        { 'bounceReceived.cheques.chequeNumber': { $in: chequeNumbers } },
        { 'chequeAllocations.chequeNumber': { $in: chequeNumbers } },
        { 'bounceReceivedAllocations.chequeNumber': { $in: chequeNumbers } }
      ]
    })
      .select('driverId driverName creditReceived bounceReceived chequeAllocations bounceReceivedAllocations')
      .populate('driverId', 'name phone')
      .lean();

    // Build a map: chequeNumber -> { driverId, driverName }
    for (const col of matchingCollections) {
      const colDriver = col.driverId;
      const colDriverName = col.driverName || colDriver?.name || '';

      // creditReceived is an OBJECT (not array) with a cheques sub-array
      const crCheques = col.creditReceived?.cheques || [];
      for (const chq of crCheques) {
        if (chq.chequeNumber && chequeNumbers.includes(chq.chequeNumber)) {
          chequeNumberDriverMap[chq.chequeNumber] = { driverId: colDriver, driverName: colDriverName };
        }
      }

      // bounceReceived is an OBJECT (not array) with a cheques sub-array
      const brCheques = col.bounceReceived?.cheques || [];
      for (const chq of brCheques) {
        if (chq.chequeNumber && chequeNumbers.includes(chq.chequeNumber)) {
          chequeNumberDriverMap[chq.chequeNumber] = { driverId: colDriver, driverName: colDriverName };
        }
      }

      // chequeAllocations is a top-level array
      for (const alloc of (col.chequeAllocations || [])) {
        if (alloc.chequeNumber && chequeNumbers.includes(alloc.chequeNumber)) {
          chequeNumberDriverMap[alloc.chequeNumber] = { driverId: colDriver, driverName: colDriverName };
        }
      }

      // bounceReceivedAllocations is a top-level array
      for (const alloc of (col.bounceReceivedAllocations || [])) {
        if (alloc.chequeNumber && chequeNumbers.includes(alloc.chequeNumber)) {
          chequeNumberDriverMap[alloc.chequeNumber] = { driverId: colDriver, driverName: colDriverName };
        }
      }
    }
    console.log('[searchBouncedCheques] Resolved drivers for', Object.keys(chequeNumberDriverMap).length, 'cheque numbers from CashCollection');
  }

  // Calculate outstanding for each cheque
  const enrichedCheques = cheques.map(cheque => {
    // Calculate outstanding - if not set, use full amount
    const totalRecovered = cheque.totalRecovered || 0;
    const outstanding = cheque.outstandingAmount !== undefined && cheque.outstandingAmount !== null
      ? cheque.outstandingAmount 
      : cheque.amount - totalRecovered;
    
    // 1. Try driverId directly on the cheque record
    let driverId = cheque.driverId;
    let driverName = cheque.driverName;

    // 2. Fall back to the linked CashCollection's driver
    if (!driverId && cheque.collectionId) {
      driverId = cheque.collectionId.driverId;
      driverName = cheque.collectionId.driverName || cheque.collectionId.driverId?.name || driverName;
    }

    // 3. Fall back to CashCollection lookup by cheque number (for historical records)
    if (!driverId && !driverName && cheque.chequeNumber && chequeNumberDriverMap[cheque.chequeNumber]) {
      const found = chequeNumberDriverMap[cheque.chequeNumber];
      driverId = found.driverId;
      driverName = found.driverName || found.driverId?.name || '';
    }
    
    return {
      ...cheque,
      outstandingAmount: Math.max(0, outstanding), // Ensure non-negative
      totalRecovered: totalRecovered,
      customerName: cheque.retailerName || cheque.distributorName || cheque.shopName || cheque.retailerId?.name || cheque.retailerId?.shopName || 'Unknown',
      customerPhone: cheque.retailerPhone || cheque.retailerId?.phone || '',
      driverId,
      driverName
    };
  });

  // DON'T filter by outstanding - show all bounced cheques
  // User can see which ones still have outstanding amount
  console.log('[searchBouncedCheques] Returning cheques:', enrichedCheques.length);

  return {
    success: true,
    cheques: enrichedCheques
  };
};

/**
 * Record bounce recovery for a cheque
 * This is called from Collection Details - Bounce Received tab
 * NO credit management effects - just record recovery against the bounced cheque
 * 
 * @param {string} parentChequeId - The bounced cheque ID
 * @param {object} recoveryData - Recovery details
 * @param {string} userId - User recording the recovery
 */
export const recordBounceRecovery = async (parentChequeId, recoveryData, userId) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Find the parent (bounced) cheque
    const parentCheque = await ChequeManagement.findById(parentChequeId);
    if (!parentCheque) {
      throw new Error('Bounced cheque not found');
    }

    const hasBounceMarker = parentCheque.status === 'Bounced' ||
      Number(parentCheque.bounceFine || 0) > 0 ||
      !!parentCheque.bouncedAt;

    if (!hasBounceMarker) {
      throw new Error('Can only record recovery for bounced cheques');
    }

    const {
      recoveryMethod, // 'Cash' or 'Cheque'
      amount,
      // For cheque recovery
      chequeNumber,
      chequeDate,
      bankName,
      // Collection reference
      collectionId,
      remarks
    } = recoveryData;

    // Ensure amount is a number
    const recoveryAmount = parseFloat(amount) || 0;
    
    if (recoveryAmount <= 0) {
      throw new Error('Recovery amount must be greater than 0');
    }

    // Idempotency guard: avoid duplicate recovery records when settlement save is retried.
    // Repeated calls with the same parent cheque + collection + method + amount should return existing row.
    const normalizedMethod = recoveryMethod || (chequeNumber ? 'Cheque' : 'Cash');
    const duplicateQuery = {
      parentChequeId: parentCheque._id,
      isRecoveryCheque: true,
      bounceRecoveryMethod: normalizedMethod,
      recoveryAmount: recoveryAmount
    };

    if (collectionId) {
      duplicateQuery.recoveryCollectionId = collectionId;
    }

    if (normalizedMethod === 'Cheque' && chequeNumber) {
      duplicateQuery.chequeNumber = String(chequeNumber).trim();
    }

    const existingRecovery = await ChequeManagement.findOne(duplicateQuery).session(session);
    if (existingRecovery) {
      console.log(`⚠️ Duplicate recovery ignored for parent cheque ${parentCheque.chequeNumber} (collection ${collectionId || 'N/A'})`);
      await session.commitTransaction();
      return {
        success: true,
        message: 'Recovery already recorded earlier for this collection',
        parentCheque: {
          _id: parentCheque._id,
          chequeNumber: parentCheque.chequeNumber,
          amount: parentCheque.amount,
          totalRecovered: parentCheque.totalRecovered,
          outstandingAmount: parentCheque.outstandingAmount,
          status: parentCheque.status
        },
        recoveryCheque: {
          _id: existingRecovery._id,
          chequeNumber: existingRecovery.chequeNumber,
          amount: existingRecovery.amount,
          status: existingRecovery.status
        }
      };
    }

    // Calculate current outstanding - MUST include bounce fine
    // Outstanding = Original Amount + Bounce Fine (₹590) - Total Recovered
    const totalRecovered = parentCheque.totalRecovered || 0;
    const bounceFine = parentCheque.bounceFine || 0;
    const totalWithFine = parentCheque.amount + bounceFine;
    const currentOutstanding = totalWithFine - totalRecovered;
    
    console.log(`[recordBounceRecovery] Cheque ${parentCheque.chequeNumber}: amount=${parentCheque.amount}, fine=${bounceFine}, totalWithFine=${totalWithFine}, totalRecovered=${totalRecovered}, outstanding=${currentOutstanding}`);

    if (recoveryAmount > currentOutstanding) {
      throw new Error(`Recovery amount (₹${recoveryAmount}) exceeds outstanding (₹${currentOutstanding})`);
    }

    let recoveryCheque = null;

    if (recoveryMethod === 'Cheque') {
      // Create a new recovery cheque linked to the parent
      recoveryCheque = await ChequeManagement.create([{
        chequeNumber: chequeNumber,
        amount: recoveryAmount,
        depositDate: chequeDate || new Date(),
        bankName: bankName || 'Not Specified',
        status: 'Pending',
        retailerId: parentCheque.retailerId,
        wholesalerId: parentCheque.wholesalerId,
        retailerName: parentCheque.retailerName,
        retailerPhone: parentCheque.retailerPhone,
        shopType: parentCheque.shopType,
        driverId: parentCheque.driverId,  // inherit driver from parent cheque
        // Link to parent cheque
        parentChequeId: parentCheque._id,
        isRecoveryCheque: true,
        bounceRecoveryMethod: 'Cheque',
        recoveryAmount: recoveryAmount,
        recoveryDate: new Date(),
        recoveryCollectionId: collectionId,
        source: 'Bounce Recovery',
        remarks: remarks || `Recovery for bounced cheque ${parentCheque.chequeNumber}`,
        createdBy: userId
      }], { session });

      recoveryCheque = recoveryCheque[0];
      console.log(`✅ Recovery cheque created: ${chequeNumber} for ₹${recoveryAmount}`);
    } else {
      // Cash/Online recovery - ALSO create a recovery record to show in tree view
      // This is needed for visibility in Cheque Management tree
      recoveryCheque = await ChequeManagement.create([{
        chequeNumber: `CASH-${Date.now().toString().slice(-6)}`, // Unique identifier for cash recovery
        amount: recoveryAmount,
        depositDate: new Date(),
        bankName: recoveryMethod === 'Cash' ? 'CASH RECOVERY' : (recoveryMethod === 'Online' ? 'ONLINE RECOVERY' : (recoveryMethod === 'Other' ? 'OTHER RECOVERY' : 'CREDIT ADJUSTMENT')),
        status: 'Cleared', // Cash is immediately cleared
        retailerId: parentCheque.retailerId,
        wholesalerId: parentCheque.wholesalerId,
        retailerName: parentCheque.retailerName,
        retailerPhone: parentCheque.retailerPhone,
        shopType: parentCheque.shopType,
        driverId: parentCheque.driverId,  // inherit driver from parent cheque
        // Link to parent cheque
        parentChequeId: parentCheque._id,
        isRecoveryCheque: true,
        bounceRecoveryMethod: recoveryMethod, // 'Cash', 'Online', 'Credit Adjustment'
        recoveryAmount: recoveryAmount,
        recoveryDate: new Date(),
        recoveryCollectionId: collectionId,
        source: 'Bounce Recovery',
        remarks: remarks || `${recoveryMethod} recovery for bounced cheque ${parentCheque.chequeNumber}`,
        clearedAt: new Date(), // Cash is immediately cleared
        clearedBy: userId,
        createdBy: userId
      }], { session });

      recoveryCheque = recoveryCheque[0];
      console.log(`✅ ${recoveryMethod} recovery record created: ₹${recoveryAmount} for cheque ${parentCheque.chequeNumber}`);
    }

    // Update parent cheque's recovery tracking
    // Outstanding = Original Amount + Bounce Fine - Total Recovered
    const newTotalRecovered = (parentCheque.totalRecovered || 0) + recoveryAmount;
    const totalAmountWithFine = parentCheque.amount + (parentCheque.bounceFine || 0);
    const newOutstanding = totalAmountWithFine - newTotalRecovered;

    parentCheque.totalRecovered = newTotalRecovered;
    parentCheque.outstandingAmount = Math.max(0, newOutstanding);
    parentCheque.bounceRecoveryMethod = recoveryMethod;
    parentCheque.recoveryDate = new Date();
    parentCheque.recoveryCollectionId = collectionId;
    
    // If fully recovered, update status
    if (newOutstanding <= 0) {
      parentCheque.status = 'Cleared';
      parentCheque.clearedAt = new Date();
      parentCheque.clearedBy = userId;
      console.log(`✅ Bounced cheque ${parentCheque.chequeNumber} fully recovered - status changed to Cleared`);
    } else if (parentCheque.status !== 'Bounced') {
      parentCheque.status = 'Bounced';
      if (!parentCheque.bouncedAt) {
        parentCheque.bouncedAt = new Date();
        parentCheque.bouncedBy = userId;
      }
    }

    parentCheque.modifiedBy = userId;
    await parentCheque.save({ session });

    await session.commitTransaction();

    return {
      success: true,
      message: `Recovery of ₹${recoveryAmount} recorded successfully`,
      parentCheque: {
        _id: parentCheque._id,
        chequeNumber: parentCheque.chequeNumber,
        amount: parentCheque.amount,
        totalRecovered: parentCheque.totalRecovered,
        outstandingAmount: parentCheque.outstandingAmount,
        status: parentCheque.status
      },
      recoveryCheque: recoveryCheque ? {
        _id: recoveryCheque._id,
        chequeNumber: recoveryCheque.chequeNumber,
        amount: recoveryCheque.amount,
        status: recoveryCheque.status
      } : null
    };

  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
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

/**
 * Cleanup duplicate recovery cheques
 * Finds recovery cheques with same chequeNumber + parentChequeId and removes the one with less info (Unknown retailer)
 * Runs once on server startup
 */
export const cleanupDuplicateRecoveryCheques = async () => {
  try {
    // Find recovery cheques grouped by chequeNumber (regardless of parentChequeId)
    // The duplicates have same chequeNumber but one has parentChequeId=null (bad, from auto-create) 
    // and one has proper parentChequeId (good, from recovery modal)
    const duplicates = await ChequeManagement.aggregate([
      { $match: { source: 'Bounce Recovery' } },
      { 
        $group: { 
          _id: '$chequeNumber', 
          count: { $sum: 1 }, 
          ids: { $push: '$_id' },
          retailerNames: { $push: '$retailerName' },
          parentIds: { $push: '$parentChequeId' }
        } 
      },
      { $match: { count: { $gt: 1 } } }
    ]);

    let removed = 0;
    for (const dup of duplicates) {
      const cheques = await ChequeManagement.find({ _id: { $in: dup.ids } }).sort({ createdAt: 1 }).lean();
      
      // Keep the one with proper parentChequeId and retailer info, remove the "Unknown" ones
      let keepIdx = -1;
      for (let i = 0; i < cheques.length; i++) {
        const hasParent = cheques[i].parentChequeId != null;
        const hasName = cheques[i].retailerName && cheques[i].retailerName !== 'Unknown';
        if (hasParent && hasName) {
          keepIdx = i;
          break;
        }
      }
      // If no good one found, keep the first one
      if (keepIdx === -1) keepIdx = 0;
      
      for (let i = 0; i < cheques.length; i++) {
        if (i !== keepIdx) {
          await ChequeManagement.findByIdAndDelete(cheques[i]._id);
          removed++;
          console.log(`🧹 Removed duplicate: ${cheques[i].chequeNumber} (${cheques[i].retailerName || 'Unknown'}) - kept ${cheques[keepIdx].retailerName || 'first'}`);
        }
      }
    }

    // Also remove orphaned recovery cheques with no parentChequeId and Unknown retailer
    const orphans = await ChequeManagement.find({
      source: 'Bounce Recovery',
      parentChequeId: null,
      retailerName: { $in: ['Unknown', null, ''] }
    }).lean();

    for (const orphan of orphans) {
      await ChequeManagement.findByIdAndDelete(orphan._id);
      removed++;
      console.log(`🧹 Removed orphan recovery cheque: ${orphan.chequeNumber} (no parent, Unknown retailer)`);
    }
    
    if (removed > 0) {
      console.log(`🧹 Cleaned up ${removed} bad recovery cheques total`);
    } else {
      console.log('✅ No duplicate/orphan recovery cheques found');
    }
    
    return { removed };
  } catch (error) {
    console.error('❌ Error cleaning up recovery cheques:', error.message);
    return { removed: 0, error: error.message };
  }
};
