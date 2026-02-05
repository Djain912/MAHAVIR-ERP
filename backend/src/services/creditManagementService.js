/**
 * Credit Management Service
 * Business logic for credit tracking and payment management
 */

import CreditManagement from '../models/CreditManagement.js';
import CreditLedger from '../models/CreditLedger.js';
import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';
import mongoose from 'mongoose';

/**
 * Initialize or get credit record for a party
 */
export const getOrCreateCreditRecord = async (partyType, partyId) => {
  try {
    // Check if record exists - search by partyId ONLY (not partyType)
    // This handles cases where shopType might be incorrectly labeled as Retailer vs Wholesaler
    let creditRecord = await CreditManagement.findOne({ partyId });
    
    if (creditRecord) {
      // If found but partyType doesn't match, log warning but continue
      if (creditRecord.partyType !== partyType) {
        console.warn(`⚠️ PartyType mismatch for ${creditRecord.partyName}: allocation says ${partyType}, record has ${creditRecord.partyType}. Using existing record.`);
      }
      return creditRecord;
    }
    
    // Fetch party details - try Retailer first, then Wholesaler
    let party = await Retailer.findById(partyId);
    let actualPartyType = 'Retailer';
    
    if (!party) {
      party = await Wholesaler.findById(partyId);
      actualPartyType = 'Wholesaler';
    }
    
    if (!party) {
      console.warn(`⚠️ Party with ID ${partyId} not found in Retailer or Wholesaler - skipping credit record creation`);
      return null;
    }
    
    // Create new credit record with ACTUAL partyType (not the one passed in)
    creditRecord = await CreditManagement.create({
      partyType: actualPartyType,
      partyId,
      partyName: party.name,
      partyCode: party.code || party.retailerCode || party.wholesalerCode,
      contactNumber: party.contactNumber,
      address: party.address,
      creditLimit: party.creditLimit || 0,
      paymentTermsDays: party.paymentTermsDays || 30
    });
    
    console.log(`✅ Created credit record for ${actualPartyType}: ${party.name}`);
    return creditRecord;
  } catch (error) {
    console.error('Error in getOrCreateCreditRecord:', error);
    throw error;
  }
};

/**
 * Add credit transaction (credit given or payment received)
 */
export const addCreditTransaction = async (partyType, partyId, transactionData, userId) => {
  try {
    const creditRecord = await getOrCreateCreditRecord(partyType, partyId);
    
    // If party not found, skip transaction
    if (!creditRecord) {
      console.warn(`⚠️ Skipping credit transaction - ${partyType} with ID ${partyId} not found`);
      return null;
    }
    
    // Add transaction to history
    const transaction = {
      ...transactionData,
      createdBy: userId,
      date: transactionData.date || new Date()
    };
    
    creditRecord.transactions.push(transaction);
    
    // Update totals based on transaction type
    if (transactionData.transactionType === 'Credit Given') {
      creditRecord.totalCreditGiven += transactionData.amount;
      creditRecord.lastCreditDate = transaction.date;
    } else if (transactionData.transactionType === 'Payment Received') {
      creditRecord.totalPaymentReceived += transactionData.amount;
      creditRecord.lastPaymentDate = transaction.date;
    } else if (transactionData.transactionType === 'Credit Adjustment') {
      // Can be positive or negative
      creditRecord.totalCreditGiven += transactionData.amount;
    } else if (transactionData.transactionType === 'bill_cancelled') {
      // Bill cancellation reduces the outstanding balance (treated as payment)
      creditRecord.totalPaymentReceived += transactionData.amount;
      creditRecord.lastPaymentDate = transaction.date;
    }
    
    // Calculate days past due
    if (creditRecord.lastCreditDate) {
      const daysSinceCredit = Math.floor(
        (new Date() - new Date(creditRecord.lastCreditDate)) / (1000 * 60 * 60 * 24)
      );
      creditRecord.daysPastDue = Math.max(0, daysSinceCredit - creditRecord.paymentTermsDays);
      
      // Calculate overdue amount
      if (creditRecord.daysPastDue > 0) {
        creditRecord.overdueAmount = creditRecord.outstandingBalance;
      } else {
        creditRecord.overdueAmount = 0;
      }
    }
    
    creditRecord.modifiedBy = userId;
    await creditRecord.save();
    
    console.log(`✅ Added ${transactionData.transactionType}: ₹${transactionData.amount} for ${creditRecord.partyName}`);
    return creditRecord;
  } catch (error) {
    console.error('Error adding credit transaction:', error);
    throw error;
  }
};

/**
 * Get all credit records with filters
 * Now includes Counter Sale customers from CreditLedger
 */
export const getAllCreditRecords = async (filters = {}) => {
  const query = {};
  
  // If filtering by partyType and it's Counter Sale, we need different logic
  const includeCounterSales = !filters.partyType || filters.partyType === 'Counter Sale';
  const includeRetailersWholesalers = !filters.partyType || filters.partyType !== 'Counter Sale';
  
  if (filters.partyType && filters.partyType !== 'Counter Sale') {
    query.partyType = filters.partyType;
  }
  
  if (filters.creditStatus) {
    query.creditStatus = filters.creditStatus;
  }
  
  if (filters.search) {
    query.$or = [
      { partyName: { $regex: filters.search, $options: 'i' } },
      { partyCode: { $regex: filters.search, $options: 'i' } }
    ];
  }
  
  // Outstanding balance filter
  if (filters.minOutstanding) {
    query.outstandingBalance = { $gte: parseFloat(filters.minOutstanding) };
  }
  
  const page = parseInt(filters.page) || 1;
  // Increased default limit to 500 to show all parties
  const limit = parseInt(filters.limit) || 500;
  const sortBy = filters.sortBy || 'outstandingBalance';
  const sortOrder = filters.sortOrder === 'asc' ? 1 : -1;
  
  let allRecords = [];
  let totalCount = 0;
  
  // Get Retailer/Wholesaler records from CreditManagement
  // This should include BOTH Retailers AND Wholesalers
  if (includeRetailersWholesalers && filters.partyType !== 'Counter Sale') {
    console.log('[CreditMgmt] Fetching Retailers/Wholesalers with query:', query);
    const [records, total] = await Promise.all([
      CreditManagement.find(query)
        .populate('partyId')
        .sort({ [sortBy]: sortOrder })
        .lean(),
      CreditManagement.countDocuments(query)
    ]);
    console.log(`[CreditMgmt] Found ${records.length} Retailer/Wholesaler records`);
    // Log party types found
    const partyTypes = [...new Set(records.map(r => r.partyType))];
    console.log(`[CreditMgmt] Party types found:`, partyTypes);
    allRecords = [...records];
    totalCount = total;
  }
  
  // Get Counter Sale customers from CreditLedger (aggregated)
  if (includeCounterSales) {
    const counterSaleQuery = { customerType: 'Counter Sale' };
    
    if (filters.search) {
      counterSaleQuery.customerName = { $regex: filters.search, $options: 'i' };
    }
    
    // Aggregate Counter Sale customers with their totals
    const counterSaleRecords = await CreditLedger.aggregate([
      { $match: counterSaleQuery },
      { 
        $group: {
          _id: { customerId: '$customerId', customerName: '$customerName' },
          partyName: { $first: '$customerName' },
          customerType: { $first: '$customerType' },
          totalCreditGiven: { 
            $sum: { 
              $cond: [
                { $in: ['$transactionType', ['CREDIT_GIVEN']] }, 
                '$amount', 
                0 
              ] 
            } 
          },
          totalPaymentReceived: { 
            $sum: { 
              $cond: [
                { $in: ['$transactionType', ['CREDIT_RECEIVED', 'BILL_CANCELLED']] }, 
                { $abs: '$amount' }, 
                0 
              ] 
            } 
          },
          lastCreditDate: { 
            $max: { 
              $cond: [
                { $eq: ['$transactionType', 'CREDIT_GIVEN'] }, 
                '$createdAt', 
                null 
              ] 
            } 
          },
          lastPaymentDate: { 
            $max: { 
              $cond: [
                { $in: ['$transactionType', ['CREDIT_RECEIVED', 'BILL_CANCELLED']] }, 
                '$createdAt', 
                null 
              ] 
            } 
          },
          transactionCount: { $sum: 1 }
        }
      },
      {
        $project: {
          _id: { $ifNull: ['$_id.customerId', { $toString: '$_id.customerName' }] },
          partyId: '$_id.customerId',
          partyType: { $literal: 'Counter Sale' },
          partyName: '$partyName',
          partyCode: { $literal: '' },
          totalCreditGiven: 1,
          totalPaymentReceived: 1,
          outstandingBalance: { $subtract: ['$totalCreditGiven', '$totalPaymentReceived'] },
          lastCreditDate: 1,
          lastPaymentDate: 1,
          transactionCount: 1,
          creditStatus: {
            $cond: [
              { $gt: [{ $subtract: ['$totalCreditGiven', '$totalPaymentReceived'] }, 0] },
              'Active',
              'Clear'
            ]
          }
        }
      },
      // Filter by credit status if specified
      ...(filters.creditStatus ? [{ $match: { creditStatus: filters.creditStatus } }] : []),
      // Filter by outstanding balance
      ...(filters.minOutstanding ? [{ $match: { outstandingBalance: { $gte: parseFloat(filters.minOutstanding) } } }] : []),
      { $sort: { [sortBy]: sortOrder } }
    ]);
    
    console.log(`[CreditMgmt] Found ${counterSaleRecords.length} Counter Sale records from CreditLedger`);
    
    // Add counter sale records to the mix
    allRecords = [...allRecords, ...counterSaleRecords];
    totalCount += counterSaleRecords.length;
  }
  
  // ALSO check CreditLedger for Retailers/Wholesalers not in CreditManagement model
  // This handles cases where credit was given via CreditLedger but party doesn't have CreditManagement record
  if (includeRetailersWholesalers && filters.partyType !== 'Counter Sale') {
    const ledgerCustomerTypes = filters.partyType 
      ? [filters.partyType] 
      : ['Retailer', 'Wholesaler'];
    
    const ledgerQuery = { customerType: { $in: ledgerCustomerTypes } };
    
    if (filters.search) {
      ledgerQuery.customerName = { $regex: filters.search, $options: 'i' };
    }
    
    // Get existing partyIds from CreditManagement records to exclude duplicates
    const existingPartyIds = allRecords
      .filter(r => r.partyId)
      .map(r => r.partyId._id?.toString() || r.partyId.toString());
    
    // Aggregate from CreditLedger for parties not in CreditManagement
    const ledgerRecords = await CreditLedger.aggregate([
      { $match: ledgerQuery },
      { 
        $group: {
          _id: { customerId: '$customerId', customerName: '$customerName', customerType: '$customerType' },
          partyName: { $first: '$customerName' },
          customerType: { $first: '$customerType' },
          totalCreditGiven: { 
            $sum: { 
              $cond: [
                { $in: ['$transactionType', ['CREDIT_GIVEN']] }, 
                '$amount', 
                0 
              ] 
            } 
          },
          totalPaymentReceived: { 
            $sum: { 
              $cond: [
                { $in: ['$transactionType', ['CREDIT_RECEIVED', 'BILL_CANCELLED']] }, 
                { $abs: '$amount' }, 
                0 
              ] 
            } 
          },
          lastCreditDate: { 
            $max: { 
              $cond: [
                { $eq: ['$transactionType', 'CREDIT_GIVEN'] }, 
                '$createdAt', 
                null 
              ] 
            } 
          },
          lastPaymentDate: { 
            $max: { 
              $cond: [
                { $in: ['$transactionType', ['CREDIT_RECEIVED', 'BILL_CANCELLED']] }, 
                '$createdAt', 
                null 
              ] 
            } 
          },
          transactionCount: { $sum: 1 }
        }
      },
      {
        $project: {
          _id: { $ifNull: ['$_id.customerId', { $toString: '$_id.customerName' }] },
          partyId: '$_id.customerId',
          partyType: '$customerType',
          partyName: '$partyName',
          partyCode: { $literal: '' },
          totalCreditGiven: 1,
          totalPaymentReceived: 1,
          outstandingBalance: { $subtract: ['$totalCreditGiven', '$totalPaymentReceived'] },
          lastCreditDate: 1,
          lastPaymentDate: 1,
          transactionCount: 1,
          creditStatus: {
            $cond: [
              { $gt: [{ $subtract: ['$totalCreditGiven', '$totalPaymentReceived'] }, 0] },
              'Active',
              'Clear'
            ]
          }
        }
      },
      // Filter by credit status if specified
      ...(filters.creditStatus ? [{ $match: { creditStatus: filters.creditStatus } }] : []),
      // Filter by outstanding balance
      ...(filters.minOutstanding ? [{ $match: { outstandingBalance: { $gte: parseFloat(filters.minOutstanding) } } }] : []),
    ]);
    
    // Filter out parties already in CreditManagement to avoid duplicates
    const newLedgerRecords = ledgerRecords.filter(r => {
      const partyIdStr = r.partyId?.toString();
      return !partyIdStr || !existingPartyIds.includes(partyIdStr);
    });
    
    console.log(`[CreditMgmt] Found ${newLedgerRecords.length} additional Retailer/Wholesaler records from CreditLedger`);
    
    allRecords = [...allRecords, ...newLedgerRecords];
    totalCount += newLedgerRecords.length;
  }
  
  // Sort combined records
  if (sortBy === 'outstandingBalance') {
    allRecords.sort((a, b) => sortOrder * (b.outstandingBalance - a.outstandingBalance));
  } else if (sortBy === 'partyName') {
    allRecords.sort((a, b) => sortOrder * a.partyName.localeCompare(b.partyName));
  }
  
  console.log(`[CreditMgmt] Total records after combining: ${allRecords.length}`);
  
  // Apply pagination to combined results
  const skip = (page - 1) * limit;
  const paginatedRecords = allRecords.slice(skip, skip + limit);
  
  return {
    creditRecords: paginatedRecords,
    pagination: {
      total: totalCount,
      page,
      limit,
      pages: Math.ceil(totalCount / limit)
    }
  };
};

/**
 * Get credit record by ID
 */
export const getCreditRecordById = async (recordId) => {
  return await CreditManagement.findById(recordId)
    .populate('partyId')
    .populate('transactions.createdBy', 'name')
    .populate('transactions.collectionId')
    .populate('transactions.chequeId');
};

/**
 * Update credit limit
 */
export const updateCreditLimit = async (recordId, newLimit, userId) => {
  const record = await CreditManagement.findById(recordId);
  
  if (!record) {
    throw new Error('Credit record not found');
  }
  
  record.creditLimit = newLimit;
  record.modifiedBy = userId;
  
  await record.save();
  return record;
};

/**
 * Get credit summary
 */
export const getCreditSummary = async (filters = {}) => {
  const summary = await CreditManagement.getSummary(filters);
  
  const totals = {
    totalRecords: 0,
    totalOutstanding: 0,
    totalCreditGiven: 0,
    totalPaymentReceived: 0,
    active: { count: 0, outstanding: 0 },
    overdue: { count: 0, outstanding: 0 },
    blocked: { count: 0, outstanding: 0 },
    cleared: { count: 0, outstanding: 0 }
  };
  
  summary.forEach(item => {
    totals.totalRecords += item.count;
    totals.totalOutstanding += item.totalOutstanding;
    totals.totalCreditGiven += item.totalCreditGiven;
    totals.totalPaymentReceived += item.totalPaymentReceived;
    
    const status = item._id.toLowerCase();
    if (totals[status]) {
      totals[status].count = item.count;
      totals[status].outstanding = item.totalOutstanding;
    }
  });
  
  return totals;
};

/**
 * Get top debtors
 */
export const getTopDebtors = async (limit = 10) => {
  return await CreditManagement.getTopDebtors(limit);
};

/**
 * Sync all retailers and wholesalers to credit management
 */
export const syncAllParties = async () => {
  try {
    const retailers = await Retailer.find({ active: true });
    const wholesalers = await Wholesaler.find({ active: true });
    
    let created = 0;
    let skipped = 0;
    
    // Sync retailers
    for (const retailer of retailers) {
      try {
        const existing = await CreditManagement.findOne({ 
          partyType: 'Retailer', 
          partyId: retailer._id 
        });
        
        if (!existing) {
          await getOrCreateCreditRecord('Retailer', retailer._id);
          created++;
        } else {
          skipped++;
        }
      } catch (error) {
        console.error(`Error syncing retailer ${retailer.name}:`, error.message);
      }
    }
    
    // Sync wholesalers
    for (const wholesaler of wholesalers) {
      try {
        const existing = await CreditManagement.findOne({ 
          partyType: 'Wholesaler', 
          partyId: wholesaler._id 
        });
        
        if (!existing) {
          await getOrCreateCreditRecord('Wholesaler', wholesaler._id);
          created++;
        } else {
          skipped++;
        }
      } catch (error) {
        console.error(`Error syncing wholesaler ${wholesaler.name}:`, error.message);
      }
    }
    
    return {
      message: 'Sync completed',
      created,
      skipped,
      total: created + skipped
    };
  } catch (error) {
    console.error('Error in syncAllParties:', error);
    throw error;
  }
};

/**
 * Process Bill Cancellation for Counter Sales
 * Deducts cancelled amount from credit records
 * @param {Object} data - Bill cancellation data
 * @param {string} data.counterSaleOrderId - Counter Sale Order ID
 * @param {string} data.orderNumber - Order number for reference
 * @param {string} data.partyType - 'Retailer' or 'Wholesaler'
 * @param {string} data.partyId - Party ID
 * @param {number} data.cancelledAmount - Amount to cancel/deduct
 * @param {string} data.remarks - Optional remarks
 * @param {string} userId - User performing the action
 */
export const processBillCancellation = async (data, userId) => {
  try {
    const { counterSaleOrderId, orderNumber, partyType, partyId, partyName, cancelledAmount, remarks } = data;

    if (!partyType || !cancelledAmount || cancelledAmount <= 0) {
      throw new Error('Invalid bill cancellation data');
    }

    // Get or create credit record for this party
    const creditRecord = await getOrCreateCreditRecord(partyType, partyId);

    if (!creditRecord) {
      throw new Error('Could not find or create credit record');
    }

    // Create a credit transaction to reduce the outstanding balance
    const transactionData = {
      transactionType: 'bill_cancelled',
      amount: cancelledAmount,
      referenceType: 'CounterSaleOrder',
      referenceId: counterSaleOrderId,
      description: `Bill cancelled - ${orderNumber}${remarks ? ': ' + remarks : ''}`,
      paymentMode: 'adjustment'
    };

    // Add transaction (this will reduce the outstanding balance)
    const updatedRecord = await addCreditTransaction(partyType, partyId, transactionData, userId);

    console.log(`✅ Bill cancellation processed: ₹${cancelledAmount} deducted from ${partyName || partyId}`);

    return {
      success: true,
      creditRecord: updatedRecord,
      cancelledAmount,
      message: `Bill cancellation of ₹${cancelledAmount} processed successfully`
    };
  } catch (error) {
    console.error('Error processing bill cancellation:', error);
    throw error;
  }
};

export default {
  getOrCreateCreditRecord,
  addCreditTransaction,
  getAllCreditRecords,
  getCreditRecordById,
  updateCreditLimit,
  getCreditSummary,
  getTopDebtors,
  syncAllParties,
  processBillCancellation
};
