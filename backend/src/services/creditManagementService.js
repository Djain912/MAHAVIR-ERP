/**
 * Credit Management Service
 * Business logic for credit tracking and payment management
 */

import CreditManagement from '../models/CreditManagement.js';
import CreditLedger from '../models/CreditLedger.js';
import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';
import CounterSaleCustomer from '../models/CounterSaleCustomer.js';
import Sale from '../models/Sale.js';
import ChequeManagement from '../models/ChequeManagement.js';
import CashManagement from '../models/CashManagement.js';
import RetailerCreditLedger from '../models/RetailerCreditLedger.js';
import CounterSale from '../models/CounterSale.js';
import CounterSaleOrder from '../models/CounterSaleOrder.js';
import DriverLoad from '../models/DriverLoad.js';
import CashCollection from '../models/CashCollection.js';
import ManualCashEntry from '../models/ManualCashEntry.js';
import CustomerPricing from '../models/CustomerPricing.js';
import mongoose from 'mongoose';

const normalizeTransactionType = (value) => {
  if (!value || typeof value !== 'string') return value;
  const normalized = value.trim().toLowerCase().replace(/[_\s]+/g, '_');

  if (normalized === 'credit_given') return 'Credit Given';
  if (normalized === 'payment_received' || normalized === 'credit_received') return 'Payment Received';
  if (normalized === 'credit_adjustment') return 'Credit Adjustment';
  if (normalized === 'discount_given') return 'Discount Given';
  if (normalized === 'bill_cancelled') return 'bill_cancelled';

  return value;
};

const normalizePaymentMethod = (value) => {
  if (!value || typeof value !== 'string') return value;
  const normalized = value.trim().toLowerCase().replace(/[_\s]+/g, '_');

  if (normalized === 'cash') return 'Cash';
  if (normalized === 'cheque' || normalized === 'check') return 'Cheque';
  if (normalized === 'online' || normalized === 'upi' || normalized === 'netbanking' || normalized === 'card' || normalized === 'icici' || normalized === 'union') return 'Online';
  if (normalized === 'credit_adjustment') return 'Credit Adjustment';
  if (normalized === 'adjustment') return 'Adjustment';

  return value;
};

const escapeRegex = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const nameRegex = (name = '') => new RegExp(`^${escapeRegex(name)}$`, 'i');

const getPartyModel = (partyType) => {
  if (partyType === 'Retailer') return Retailer;
  if (partyType === 'Wholesaler') return Wholesaler;
  return null;
};

/**
 * Merge duplicate parties and move all references from source -> target.
 * source party is deleted after successful reassignment.
 */
export const mergeParties = async ({ partyType, sourcePartyId, targetPartyId, remarks }, userId) => {
  const model = getPartyModel(partyType);
  if (!model) throw new Error('Only Retailer/Wholesaler merge is supported');
  if (!sourcePartyId || !targetPartyId) throw new Error('sourcePartyId and targetPartyId are required');
  if (String(sourcePartyId) === String(targetPartyId)) throw new Error('Source and target party cannot be the same');

  if (!mongoose.Types.ObjectId.isValid(sourcePartyId) || !mongoose.Types.ObjectId.isValid(targetPartyId)) {
    throw new Error('Invalid sourcePartyId or targetPartyId');
  }

  const sourceId = new mongoose.Types.ObjectId(sourcePartyId);
  const targetId = new mongoose.Types.ObjectId(targetPartyId);

  let sourceParty = await model.findById(sourceId);
  const targetParty = await model.findById(targetId);

  const sourceCMForFallback = await CreditManagement.findOne({ partyType, partyId: sourceId }).lean();

  if (!targetParty) throw new Error('Target party not found');

  // Source party can be stale/deleted while ledger references still exist.
  // In that case, continue merge using CreditManagement's denormalized party name.
  if (!sourceParty && !sourceCMForFallback) {
    throw new Error('Source party not found');
  }

  const sourceName = sourceParty?.name || sourceCMForFallback?.partyName || '';
  const targetName = targetParty.name;
  const sourceNameRx = sourceName ? nameRegex(sourceName) : null;

  let session = await mongoose.startSession();
  const stats = {
    sale: 0,
    cheque: 0,
    cashManagement: 0,
    retailerCreditLedger: 0,
    counterSale: 0,
    counterSaleOrder: 0,
    creditLedger: 0,
    driverLoad: 0,
    cashCollection: 0,
    counterSaleCustomer: 0,
    manualCashEntry: 0,
    customerPricing: 0,
    creditManagement: 0
  };

  const isTransactionUnsupported = (error) => {
    const msg = String(error?.message || '');
    return (
      msg.includes('Transaction numbers are only allowed on a replica set member or mongos') ||
      msg.includes('Transaction is not supported') ||
      msg.includes('does not support transactions')
    );
  };

  try {
    const runMergeFlow = async () => {
      // Retailer-specific references
      if (partyType === 'Retailer') {
        const saleRes = await Sale.updateMany({ retailerId: sourceId }, { $set: { retailerId: targetId } }, { session });
        stats.sale += saleRes.modifiedCount || 0;

        const cashMgmtRes = await CashManagement.updateMany({ retailerId: sourceId }, { $set: { retailerId: targetId } }, { session });
        stats.cashManagement += cashMgmtRes.modifiedCount || 0;

        const rclRes = await RetailerCreditLedger.updateMany(
          { retailerId: sourceId },
          { $set: { retailerId: targetId, retailerName: targetName } },
          { session }
        );
        stats.retailerCreditLedger += rclRes.modifiedCount || 0;
      }

      // Cheque management references
      const chequeQuery = partyType === 'Retailer'
        ? { retailerId: sourceId }
        : { wholesalerId: sourceId };
      const chequeSet = partyType === 'Retailer'
        ? { retailerId: targetId, retailerName: targetName, shopType: 'Retailer' }
        : { wholesalerId: targetId, retailerName: targetName, shopType: 'Wholesaler' };

      const chequeRes = await ChequeManagement.updateMany(chequeQuery, { $set: chequeSet }, { session });
      stats.cheque += chequeRes.modifiedCount || 0;

      if (sourceNameRx) {
        const chequeNameRes = await ChequeManagement.updateMany(
          { retailerName: sourceNameRx },
          { $set: { retailerName: targetName } },
          { session }
        );
        stats.cheque += chequeNameRes.modifiedCount || 0;
      }

      const chequeAllocRes = await ChequeManagement.updateMany(
        {
          'allocations.customerId': sourceId,
          'allocations.customerType': partyType
        },
        {
          $set: {
            'allocations.$[elem].customerId': targetId,
            'allocations.$[elem].customerName': targetName
          }
        },
        {
          arrayFilters: [{ 'elem.customerId': sourceId, 'elem.customerType': partyType }],
          session
        }
      );
      stats.cheque += chequeAllocRes.modifiedCount || 0;

      // Counter Sale references
      if (partyType === 'Retailer') {
        const csRes = await CounterSale.updateMany(
          { retailerId: sourceId },
          { $set: { retailerId: targetId, customerName: targetName } },
          { session }
        );
        stats.counterSale += csRes.modifiedCount || 0;
      } else {
        const csRes = await CounterSale.updateMany(
          { wholesalerId: sourceId },
          { $set: { wholesalerId: targetId, customerName: targetName } },
          { session }
        );
        stats.counterSale += csRes.modifiedCount || 0;
      }

      // Counter sale customer remap (if linked)
      const sourceCounterCustomerId = sourceParty?.counterSaleCustomerId || null;
      const targetCounterCustomerId = targetParty.counterSaleCustomerId || null;

      const cscRes = await CounterSaleCustomer.updateMany(
        { originalCustomerId: sourceId, originalCustomerType: partyType },
        { $set: { originalCustomerId: targetId, originalCustomerType: partyType, name: targetName } },
        { session }
      );
      stats.counterSaleCustomer += cscRes.modifiedCount || 0;

      if (sourceCounterCustomerId && targetCounterCustomerId && String(sourceCounterCustomerId) !== String(targetCounterCustomerId)) {
        const csoRes = await CounterSaleOrder.updateMany(
          { customerId: sourceCounterCustomerId },
          { $set: { customerId: targetCounterCustomerId, customerName: targetName, customerType: partyType } },
          { session }
        );
        stats.counterSaleOrder += csoRes.modifiedCount || 0;

        const clCounterRes = await CreditLedger.updateMany(
          { customerId: sourceCounterCustomerId, customerType: 'Counter Sale' },
          { $set: { customerId: targetCounterCustomerId, customerName: targetName } },
          { session }
        );
        stats.creditLedger += clCounterRes.modifiedCount || 0;
      }

      // Counter sale orders with denormalized names
      if (sourceNameRx) {
        const csoNameRes = await CounterSaleOrder.updateMany(
          { customerType: partyType, customerName: sourceNameRx },
          { $set: { customerName: targetName } },
          { session }
        );
        stats.counterSaleOrder += csoNameRes.modifiedCount || 0;
      }

      // Credit ledger references
      const clIdRes = await CreditLedger.updateMany(
        { customerId: sourceId, customerType: partyType },
        { $set: { customerId: targetId, customerName: targetName } },
        { session }
      );
      stats.creditLedger += clIdRes.modifiedCount || 0;

      if (sourceNameRx) {
        const clNameRes = await CreditLedger.updateMany(
          { customerType: partyType, customerName: sourceNameRx },
          { $set: { customerName: targetName } },
          { session }
        );
        stats.creditLedger += clNameRes.modifiedCount || 0;
      }

      // DriverLoad manualProducts references
      const dlRes = await DriverLoad.updateMany(
        { 'manualProducts.partyId': sourceId, 'manualProducts.partyType': partyType },
        {
          $set: {
            'manualProducts.$[elem].partyId': targetId,
            'manualProducts.$[elem].partyName': targetName
          }
        },
        {
          arrayFilters: [{ 'elem.partyId': sourceId, 'elem.partyType': partyType }],
          session
        }
      );
      stats.driverLoad += dlRes.modifiedCount || 0;

      // CashCollection nested references
      const ccArrays = [
        'cashAllocations',
        'chequeAllocations',
        'creditAllocations',
        'previousCredits',
        'creditReceivedAllocations',
        'bounceReceivedAllocations'
      ];

      for (const arr of ccArrays) {
        const byIdRes = await CashCollection.updateMany(
          { [`${arr}.shopId`]: sourceId },
          {
            $set: {
              [`${arr}.$[elem].shopId`]: targetId,
              [`${arr}.$[elem].shopName`]: targetName
            }
          },
          {
            arrayFilters: [{ 'elem.shopId': sourceId }],
            session
          }
        );
        stats.cashCollection += byIdRes.modifiedCount || 0;

        if (sourceNameRx) {
          const byNameRes = await CashCollection.updateMany(
            { [`${arr}.shopName`]: sourceNameRx },
            { $set: { [`${arr}.$[elem].shopName`]: targetName } },
            {
              arrayFilters: [{ 'elem.shopName': sourceNameRx }],
              session
            }
          );
          stats.cashCollection += byNameRes.modifiedCount || 0;
        }
      }

      if (sourceNameRx) {
        const ccBounceNameRes = await CashCollection.updateMany(
          { 'bounceReceivedAllocations.customerName': sourceNameRx },
          { $set: { 'bounceReceivedAllocations.$[elem].customerName': targetName } },
          {
            arrayFilters: [{ 'elem.customerName': sourceNameRx }],
            session
          }
        );
        stats.cashCollection += ccBounceNameRes.modifiedCount || 0;
      }

      if (sourceNameRx) {
        for (const path of ['creditReceived.cheques', 'bounceReceived.cheques']) {
          const ccChequeRes = await CashCollection.updateMany(
            { [`${path}.partyName`]: sourceNameRx },
            { $set: { [`${path}.$[elem].partyName`]: targetName } },
            {
              arrayFilters: [{ 'elem.partyName': sourceNameRx }],
              session
            }
          );
          stats.cashCollection += ccChequeRes.modifiedCount || 0;
        }
      }

      if (sourceNameRx) {
        const ccMpRes = await CashCollection.updateMany(
          { 'manualProductsCollection.productsDelivered.partyName': sourceNameRx },
          { $set: { 'manualProductsCollection.productsDelivered.$[elem].partyName': targetName } },
          {
            arrayFilters: [{ 'elem.partyName': sourceNameRx }],
            session
          }
        );
        stats.cashCollection += ccMpRes.modifiedCount || 0;
      }

      if (sourceNameRx) {
        const ccPayRes = await CashCollection.updateMany(
          { 'creditPayments.customerName': sourceNameRx },
          { $set: { 'creditPayments.$[elem].customerName': targetName } },
          {
            arrayFilters: [{ 'elem.customerName': sourceNameRx }],
            session
          }
        );
        stats.cashCollection += ccPayRes.modifiedCount || 0;
      }

      if (sourceNameRx) {
        const ccTopRes = await CashCollection.updateMany(
          { creditCustomerName: sourceNameRx },
          { $set: { creditCustomerName: targetName } },
          { session }
        );
        stats.cashCollection += ccTopRes.modifiedCount || 0;
      }

      // Name-only references
      if (sourceNameRx) {
        const mceRes = await ManualCashEntry.updateMany(
          { customerType: partyType, customerName: sourceNameRx },
          { $set: { customerName: targetName } },
          { session }
        );
        stats.manualCashEntry += mceRes.modifiedCount || 0;
      }

      const cpRes = await CustomerPricing.updateMany(
        { customerId: sourceId, customerType: partyType },
        { $set: { customerId: targetId, customerName: targetName } },
        { session }
      );
      stats.customerPricing += cpRes.modifiedCount || 0;

      // Merge CreditManagement summary records
      const targetCMQuery = CreditManagement.findOne({ partyType, partyId: targetId });
      if (session) targetCMQuery.session(session);
      const targetCM = await targetCMQuery;
      const sourceCMQuery = CreditManagement.findOne({ partyType, partyId: sourceId });
      if (session) sourceCMQuery.session(session);
      const sourceCM = await sourceCMQuery;

      if (sourceCM && targetCM) {
        targetCM.totalCreditGiven = (targetCM.totalCreditGiven || 0) + (sourceCM.totalCreditGiven || 0);
        targetCM.totalPaymentReceived = (targetCM.totalPaymentReceived || 0) + (sourceCM.totalPaymentReceived || 0);
        targetCM.advanceBalance = (targetCM.advanceBalance || 0) + (sourceCM.advanceBalance || 0);
        targetCM.transactions = [
          ...(targetCM.transactions || []),
          ...(sourceCM.transactions || [])
        ].sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
        targetCM.partyName = targetName;
        if (userId) targetCM.modifiedBy = userId;
        await targetCM.save({ session });
        await CreditManagement.deleteOne({ _id: sourceCM._id }, { session });
        stats.creditManagement += 2;
      } else if (sourceCM && !targetCM) {
        sourceCM.partyId = targetId;
        sourceCM.partyName = targetName;
        if (userId) sourceCM.modifiedBy = userId;
        await sourceCM.save({ session });
        stats.creditManagement += 1;
      }

      // Update target aggregate balance and remove source party
      const mergedCreditBalance = (targetParty.totalCreditBalance || 0) + (sourceParty?.totalCreditBalance || 0);
      targetParty.totalCreditBalance = mergedCreditBalance;

      if (!targetParty.counterSaleCustomerId && sourceParty?.counterSaleCustomerId) {
        targetParty.counterSaleCustomerId = sourceParty.counterSaleCustomerId;
      }

      await targetParty.save({ session });
      if (sourceParty) {
        await model.deleteOne({ _id: sourceId }, { session });
      }
    };

    try {
      await session.withTransaction(runMergeFlow);
    } catch (error) {
      if (!isTransactionUnsupported(error)) {
        throw error;
      }

      console.warn('[mergeParties] Transactions unavailable, continuing without transaction wrapper:', error.message);
      // End the broken session so { session } options become { session: undefined } = no-op
      try { session.endSession(); } catch (_) { /* ignore */ }
      session = undefined;
      await runMergeFlow();
    }

    return {
      success: true,
      source: { id: String(sourceId), name: sourceName, partyType },
      target: { id: String(targetId), name: targetName, partyType },
      remarks: remarks || '',
      stats
    };
  } catch (error) {
    console.error('Error in mergeParties:', error);
    throw error;
  } finally {
    if (session) session.endSession();
  }
};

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
    
    const normalizedTransactionData = {
      ...transactionData,
      transactionType: normalizeTransactionType(transactionData.transactionType),
      paymentMethod: normalizePaymentMethod(transactionData.paymentMethod)
    };

    // Add transaction to history
    const transaction = {
      ...normalizedTransactionData,
      createdBy: userId,
      date: normalizedTransactionData.date || new Date()
    };
    
    creditRecord.transactions.push(transaction);
    
    // Update totals based on transaction type
    if (normalizedTransactionData.transactionType === 'Credit Given') {
      creditRecord.totalCreditGiven += normalizedTransactionData.amount;
      creditRecord.lastCreditDate = transaction.date;
    } else if (normalizedTransactionData.transactionType === 'Payment Received') {
      creditRecord.totalPaymentReceived += normalizedTransactionData.amount;
      creditRecord.lastPaymentDate = transaction.date;
    } else if (normalizedTransactionData.transactionType === 'Credit Adjustment') {
      // Can be positive or negative
      creditRecord.totalCreditGiven += normalizedTransactionData.amount;
    } else if (normalizedTransactionData.transactionType === 'bill_cancelled' || normalizedTransactionData.transactionType === 'Bill Cancelled') {
      // Bill cancellation reduces the outstanding balance (treated as payment)
      creditRecord.totalPaymentReceived += normalizedTransactionData.amount;
      creditRecord.lastPaymentDate = transaction.date;
    }

    // Normalize legacy enum values already present in old records to avoid validation failure
    if (Array.isArray(creditRecord.transactions)) {
      for (const tx of creditRecord.transactions) {
        tx.transactionType = normalizeTransactionType(tx.transactionType);
        if (tx.paymentMethod !== undefined && tx.paymentMethod !== null) {
          tx.paymentMethod = normalizePaymentMethod(tx.paymentMethod);
        }
      }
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
    
    console.log(`✅ Added ${normalizedTransactionData.transactionType}: ₹${normalizedTransactionData.amount} for ${creditRecord.partyName}`);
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
    // Find all retailers/wholesalers that match the search by name or businessName
    const [matchingRetailers, matchingWholesalers] = await Promise.all([
      Retailer.find({ name: { $regex: filters.search, $options: 'i' } }).select('_id').lean(),
      Wholesaler.find({
        $or: [
          { name: { $regex: filters.search, $options: 'i' } },
          { businessName: { $regex: filters.search, $options: 'i' } }
        ]
      }).select('_id').lean()
    ]);

    const matchingPartyIds = [
      ...matchingRetailers.map(r => r._id),
      ...matchingWholesalers.map(w => w._id)
    ];

    query.$or = [
      { partyName: { $regex: filters.search, $options: 'i' } },
      { partyCode: { $regex: filters.search, $options: 'i' } },
      { partyId: { $in: matchingPartyIds } }
    ];
  }
  
  // Outstanding balance filter
  if (filters.minOutstanding) {
    query.outstandingBalance = { $gte: parseFloat(filters.minOutstanding) };
  }
  
  const page = parseInt(filters.page) || 1;
  // High default limit so all parties are returned unless caller requests pagination
  const limit = parseInt(filters.limit) || 10000;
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
        .populate('partyId', 'name shopName businessName phone route address active counterSaleCustomerId')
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

    // Live-reconcile CreditManagement totals from CreditLedger
    // CreditManagement model stores stale cached totals — override with live aggregation
    if (allRecords.length > 0) {
      const cmPartyIds = allRecords
        .map(r => r.partyId?._id || r.partyId)
        .filter(Boolean);

      // Include CS customers that point to these parties (CS→Party direction)
      // so that CREDIT_RECEIVED entries stored under the CS customer ID are counted.
      const csLinksForReconcile = await CounterSaleCustomer.find({
        originalCustomerId: { $in: cmPartyIds }
      }).select('_id originalCustomerId').lean();

      const custToParty = {};
      for (const r of allRecords) {
        const pid = (r.partyId?._id || r.partyId)?.toString();
        if (pid) custToParty[pid] = pid;
      }
      for (const cs of csLinksForReconcile) {
        custToParty[cs._id.toString()] = cs.originalCustomerId.toString();
      }

      const allCustIds = Object.keys(custToParty).map(id => {
        try { return new mongoose.Types.ObjectId(id); } catch(e) { return null; }
      }).filter(Boolean);

      const liveTotals = await CreditLedger.aggregate([
        { $match: { customerId: { $in: allCustIds } } },
        {
          $group: {
            _id: '$customerId',
            given: { $sum: { $cond: [{ $eq: ['$transactionType', 'CREDIT_GIVEN'] }, { $abs: '$amount' }, 0] } },
            received: { $sum: { $cond: [{ $in: ['$transactionType', ['CREDIT_RECEIVED', 'BILL_CANCELLED']] }, { $abs: '$amount' }, 0] } },
            bounced: { $sum: { $cond: [{ $eq: ['$transactionType', 'CHEQUE_BOUNCE'] }, { $abs: '$amount' }, 0] } },
            // ADVANCE_APPLIED is a debit that offsets advance-backed payments to avoid double-counting
            advanceApplied: { $sum: { $cond: [{ $eq: ['$transactionType', 'ADVANCE_APPLIED'] }, { $abs: '$amount' }, 0] } }
          }
        }
      ]);

      const liveMap = {};
      for (const t of liveTotals) {
        const pid = custToParty[t._id?.toString()] || t._id?.toString();
        if (!pid) continue;
        if (!liveMap[pid]) liveMap[pid] = { given: 0, received: 0 };
        liveMap[pid].given += t.given || 0;
        // Subtract CHEQUE_BOUNCE (reversal) and ADVANCE_APPLIED (advance credit already counted separately)
        liveMap[pid].received += (t.received || 0) - (t.bounced || 0) - (t.advanceApplied || 0);
      }

      for (const rec of allRecords) {
        const pid = (rec.partyId?._id || rec.partyId)?.toString();
        if (pid && liveMap[pid]) {
          rec.totalCreditGiven = liveMap[pid].given;
          rec.totalPaymentReceived = liveMap[pid].received;
          rec.outstandingBalance = rec.totalCreditGiven - rec.totalPaymentReceived;
          rec.creditStatus = rec.outstandingBalance > 0 ? 'Active' : 'Clear';
        }
      }
      console.log(`[CreditMgmt] Live-reconciled ${Object.keys(liveMap).length} party totals from CreditLedger`);
    }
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
          rawPaymentReceived: { 
            $sum: { 
              $cond: [
                { $in: ['$transactionType', ['CREDIT_RECEIVED', 'BILL_CANCELLED']] }, 
                { $abs: '$amount' }, 
                0 
              ] 
            } 
          },
          totalBounced: {
            $sum: {
              $cond: [
                { $eq: ['$transactionType', 'CHEQUE_BOUNCE'] },
                { $abs: '$amount' },
                0
              ]
            }
          },
          totalAdvanceApplied: {
            $sum: {
              $cond: [
                { $eq: ['$transactionType', 'ADVANCE_APPLIED'] },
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
        $addFields: {
          totalPaymentReceived: { $subtract: [{ $subtract: ['$rawPaymentReceived', '$totalBounced'] }, '$totalAdvanceApplied'] }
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
    
    // MERGE counter sale records into their original Retailer/Wholesaler records
    // instead of showing them as separate "Counter Sale" entries
    const counterCustomerIds = counterSaleRecords.map(r => r.partyId).filter(Boolean);
    let counterToOriginalMap = {};
    
    if (counterCustomerIds.length > 0) {
      const counterCustomers = await CounterSaleCustomer.find(
        { _id: { $in: counterCustomerIds } }
      ).lean();

      // Separate those with direct links and those needing phone fallback
      const withLink = counterCustomers.filter(cc => cc.originalCustomerId);
      const needPhone = counterCustomers.filter(cc => !cc.originalCustomerId && cc.phone);

      // Direct links — no extra query needed
      for (const cc of withLink) {
        counterToOriginalMap[cc._id.toString()] = {
          originalId: cc.originalCustomerId.toString(),
          originalType: cc.originalCustomerType || cc.customerType,
          originalName: cc.name
        };
      }

      // Phone fallback — run ALL retailer + wholesaler lookups in parallel
      if (needPhone.length > 0) {
        const phones = [...new Set(needPhone.map(cc => cc.phone))];
        const [retByPhones, whlByPhones] = await Promise.all([
          Retailer.find({ phone: { $in: phones } }).lean(),
          Wholesaler.find({ phone: { $in: phones } }).lean()
        ]);
        const retPhoneMap = new Map(retByPhones.map(r => [r.phone, r]));
        const whlPhoneMap = new Map(whlByPhones.map(w => [w.phone, w]));

        // Fix backlinks in parallel for all found matches
        const backlinkOps = [];
        for (const cc of needPhone) {
          const ret = retPhoneMap.get(cc.phone);
          if (ret) {
            counterToOriginalMap[cc._id.toString()] = { originalId: ret._id.toString(), originalType: 'Retailer', originalName: cc.name };
            backlinkOps.push(
              CounterSaleCustomer.findByIdAndUpdate(cc._id, { originalCustomerId: ret._id, originalCustomerType: 'Retailer' }),
              Retailer.findByIdAndUpdate(ret._id, { counterSaleCustomerId: cc._id })
            );
            console.log(`[CreditMgmt] Phone fallback: linked ${cc.name} → Retailer ${ret._id}`);
            continue;
          }
          const whl = whlPhoneMap.get(cc.phone);
          if (whl) {
            counterToOriginalMap[cc._id.toString()] = { originalId: whl._id.toString(), originalType: 'Wholesaler', originalName: cc.name };
            backlinkOps.push(
              CounterSaleCustomer.findByIdAndUpdate(cc._id, { originalCustomerId: whl._id, originalCustomerType: 'Wholesaler' }),
              Wholesaler.findByIdAndUpdate(whl._id, { counterSaleCustomerId: cc._id })
            );
            console.log(`[CreditMgmt] Phone fallback: linked ${cc.name} → Wholesaler ${whl._id}`);
          }
        }
        if (backlinkOps.length > 0) await Promise.all(backlinkOps); // fire-and-forget style, parallel
      }
      console.log(`[CreditMgmt] Found ${Object.keys(counterToOriginalMap).length} counter-sale → original customer mappings`);
    }
    
    for (const csRecord of counterSaleRecords) {
      const counterIdStr = csRecord.partyId?.toString();
      const mapping = counterToOriginalMap[counterIdStr];
      
      if (mapping) {
        // Find if the original Retailer/Wholesaler already exists in allRecords
        const existingIdx = allRecords.findIndex(r => {
          const existingPartyId = r.partyId?._id?.toString() || r.partyId?.toString();
          return existingPartyId === mapping.originalId;
        });
        
        if (existingIdx >= 0) {
          // SKIP: CreditManagement record already has correct totals from addCreditTransaction()
          // calls during bifurcation processing. Merging CreditLedger counter-sale amounts here
          // would double-count every transaction (CreditManagement model + CreditLedger aggregate
          // both include the same amounts). Trust the stored CreditManagement totals.
          console.log(`[CreditMgmt] CreditManagement record exists for ${mapping.originalType} "${mapping.originalName}" — skipping CreditLedger counter-sale merge (already included in CreditManagement totals)`);
          // Don't add as separate entry, don't increment totalCount
        } else {
          // Original customer doesn't have a CreditManagement record yet
          // Show under original type (Retailer/Wholesaler) instead of "Counter Sale"
          csRecord.partyType = mapping.originalType;
          csRecord.partyId = mapping.originalId;
          allRecords.push(csRecord);
          totalCount++;
        }
      } else {
        // No mapping found (orphan counter sale customer) — add as-is
        allRecords.push(csRecord);
        totalCount++;
      }
    }
  }
  
  // ALSO check CreditLedger for Retailers/Wholesalers not in CreditManagement model
  // This handles cases where credit was given via CreditLedger but party doesn't have CreditManagement record
  if (includeRetailersWholesalers && filters.partyType !== 'Counter Sale') {
    const ledgerCustomerTypes = filters.partyType 
      ? [filters.partyType] 
      : ['Retailer', 'Wholesaler'];
    
    const ledgerQuery = { customerType: { $in: ledgerCustomerTypes } };
    
    if (filters.search) {
      const [matchingRetIds, matchingWhlIds] = await Promise.all([
        Retailer.find({ name: { $regex: filters.search, $options: 'i' } }).select('_id').lean(),
        Wholesaler.find({
          $or: [
            { name: { $regex: filters.search, $options: 'i' } },
            { businessName: { $regex: filters.search, $options: 'i' } }
          ]
        }).select('_id').lean()
      ]);
      const matchedIds = [...matchingRetIds.map(r => r._id), ...matchingWhlIds.map(w => w._id)];

      ledgerQuery.$or = [
        { customerName: { $regex: filters.search, $options: 'i' } },
        { customerId: { $in: matchedIds } }
      ];
    }
    
    // Get existing partyIds from CreditManagement records to exclude duplicates
    const existingPartyIds = allRecords
      .filter(r => r.partyId)
      .map(r => r.partyId._id?.toString() || r.partyId.toString());
    
    // ALSO collect CounterSaleCustomer IDs linked to existing parties
    // This handles CreditLedger entries that have customerId=CounterSaleCustomerID but customerType='Wholesaler'/'Retailer'
    const allCounterSaleLinks = await CounterSaleCustomer.find({
      originalCustomerId: { $in: existingPartyIds.map(id => {
        try { return new mongoose.Types.ObjectId(id); } catch(e) { return id; }
      }) }
    }).lean();
    const linkedCounterSaleIds = allCounterSaleLinks.map(cc => cc._id.toString());
    // Merge: existingPartyIds now contains both original IDs and their linked CounterSaleCustomer IDs
    const allExistingIds = new Set([...existingPartyIds, ...linkedCounterSaleIds]);
    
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
          rawPaymentReceived: { 
            $sum: { 
              $cond: [
                { $in: ['$transactionType', ['CREDIT_RECEIVED', 'BILL_CANCELLED']] }, 
                { $abs: '$amount' }, 
                0 
              ] 
            } 
          },
          totalBounced: {
            $sum: {
              $cond: [
                { $eq: ['$transactionType', 'CHEQUE_BOUNCE'] },
                { $abs: '$amount' },
                0
              ]
            }
          },
          totalAdvanceApplied: {
            $sum: {
              $cond: [
                { $eq: ['$transactionType', 'ADVANCE_APPLIED'] },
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
        $addFields: {
          totalPaymentReceived: { $subtract: [{ $subtract: ['$rawPaymentReceived', '$totalBounced'] }, '$totalAdvanceApplied'] }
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
    
    // Batch-load any CounterSaleCustomers referenced in ledgerRecords upfront (avoids per-record lookups)
    const unknownLedgerIds = ledgerRecords
      .map(r => r.partyId?.toString())
      .filter(id => id && !allExistingIds.has(id));
    let csLookupMap = new Map(); // csId → originalCustomerId string
    if (unknownLedgerIds.length > 0) {
      const csMatches = await CounterSaleCustomer.find({
        _id: { $in: unknownLedgerIds.map(id => { try { return new mongoose.Types.ObjectId(id); } catch(e) { return null; } }).filter(Boolean) }
      }).lean();
      for (const cs of csMatches) {
        if (cs.originalCustomerId) csLookupMap.set(cs._id.toString(), cs.originalCustomerId.toString());
      }
    }

    // Filter out parties already in allRecords, and merge any that resolve to existing parties via CounterSaleCustomer link
    const newLedgerRecords = [];
    for (const r of ledgerRecords) {
      const partyIdStr = r.partyId?.toString();
      
      if (!partyIdStr) { newLedgerRecords.push(r); continue; }
      
      // Direct match — skip (CreditManagement model totals are authoritative)
      if (allExistingIds.has(partyIdStr)) continue;
      
      // Check if it's a CounterSaleCustomer linked to an existing party (using preloaded map)
      const origIdStr = csLookupMap.get(partyIdStr);
      if (origIdStr) {
        const mergeIdx = allRecords.findIndex(rec => {
          const recId = rec.partyId?._id?.toString() || rec.partyId?.toString();
          return recId === origIdStr;
        });
        if (mergeIdx >= 0) {
          allRecords[mergeIdx].totalCreditGiven = (allRecords[mergeIdx].totalCreditGiven || 0) + (r.totalCreditGiven || 0);
          allRecords[mergeIdx].totalPaymentReceived = (allRecords[mergeIdx].totalPaymentReceived || 0) + (r.totalPaymentReceived || 0);
          allRecords[mergeIdx].outstandingBalance = allRecords[mergeIdx].totalCreditGiven - allRecords[mergeIdx].totalPaymentReceived;
          allRecords[mergeIdx].creditStatus = allRecords[mergeIdx].outstandingBalance > 0 ? 'Active' : 'Clear';
          continue;
        }
      }
      
      newLedgerRecords.push(r);
    }
    
    console.log(`[CreditMgmt] Found ${newLedgerRecords.length} additional Retailer/Wholesaler records from CreditLedger`);
    
    allRecords = [...allRecords, ...newLedgerRecords];
    totalCount += newLedgerRecords.length;
  }
  
  // ============ FINAL DEDUPLICATION PASS ============
  // Batch-load all CounterSaleCustomer backlinks for all records at once (replaces per-record await)
  const allRecordPartyIds = allRecords
    .map(r => r.partyId?._id?.toString() || r.partyId?.toString())
    .filter(Boolean);
  const batchCsLinks = await CounterSaleCustomer.find({
    _id: { $in: allRecordPartyIds.map(id => { try { return new mongoose.Types.ObjectId(id); } catch(e) { return null; } }).filter(Boolean) }
  }).lean();
  const batchCsMap = new Map(); // csId → originalCustomerId string
  for (const cs of batchCsLinks) {
    if (cs.originalCustomerId) batchCsMap.set(cs._id.toString(), cs.originalCustomerId.toString());
  }

  const deduped = [];
  const seenOriginalIds = new Map(); // originalId -> index in deduped

  for (const rec of allRecords) {
    const recPartyIdStr = rec.partyId?._id?.toString() || rec.partyId?.toString();
    if (!recPartyIdStr) {
      deduped.push(rec);
      continue;
    }

    // Use preloaded batch map instead of per-record DB query
    const resolvedOriginalId = batchCsMap.get(recPartyIdStr) || recPartyIdStr;

    if (seenOriginalIds.has(resolvedOriginalId)) {
      // Merge into existing
      const existingIdx = seenOriginalIds.get(resolvedOriginalId);
      deduped[existingIdx].totalCreditGiven = (deduped[existingIdx].totalCreditGiven || 0) + (rec.totalCreditGiven || 0);
      deduped[existingIdx].totalPaymentReceived = (deduped[existingIdx].totalPaymentReceived || 0) + (rec.totalPaymentReceived || 0);
      deduped[existingIdx].outstandingBalance = deduped[existingIdx].totalCreditGiven - deduped[existingIdx].totalPaymentReceived;
      deduped[existingIdx].creditStatus = deduped[existingIdx].outstandingBalance > 0 ? 'Active' : 'Clear';
      console.log(`[CreditMgmt] Final dedup merged "${rec.partyName}" (${rec.partyType}) into "${deduped[existingIdx].partyName}" (${deduped[existingIdx].partyType})`);
    } else {
      // Also try to match by name + same party type (catches orphan counter sale records with matching names)
      const nameMatch = deduped.findIndex(d =>
        d.partyName && rec.partyName &&
        d.partyName.trim().toLowerCase() === rec.partyName.trim().toLowerCase() &&
        (d.partyType === rec.partyType || d.partyType === 'Counter Sale' || rec.partyType === 'Counter Sale')
      );
      if (nameMatch >= 0) {
        const ni = nameMatch;
        deduped[ni].totalCreditGiven = (deduped[ni].totalCreditGiven || 0) + (rec.totalCreditGiven || 0);
        deduped[ni].totalPaymentReceived = (deduped[ni].totalPaymentReceived || 0) + (rec.totalPaymentReceived || 0);
        deduped[ni].outstandingBalance = deduped[ni].totalCreditGiven - deduped[ni].totalPaymentReceived;
        deduped[ni].creditStatus = deduped[ni].outstandingBalance > 0 ? 'Active' : 'Clear';
        // Prefer the non-Counter Sale type label
        if (deduped[ni].partyType === 'Counter Sale' && rec.partyType !== 'Counter Sale') {
          deduped[ni].partyType = rec.partyType;
        }
        console.log(`[CreditMgmt] Final dedup (name match) merged "${rec.partyName}" into existing record`);
        // Map the resolved original ID to this slot
        seenOriginalIds.set(resolvedOriginalId, ni);
        seenOriginalIds.set(recPartyIdStr, ni);
      } else {
        seenOriginalIds.set(resolvedOriginalId, deduped.length);
        if (resolvedOriginalId !== recPartyIdStr) seenOriginalIds.set(recPartyIdStr, deduped.length);
        deduped.push(rec);
      }
    }
  }

  allRecords = deduped;
  totalCount = allRecords.length;
  console.log(`[CreditMgmt] After final dedup: ${allRecords.length} records`);

  // Fetch active Retailers and Wholesalers to ensure ALL active parties are shown
  const [activeRetailers, activeWholesalers] = await Promise.all([
    Retailer.find({ active: true }).lean(),
    Wholesaler.find({ active: true }).lean()
  ]);

  const existingPartyIds = new Set(allRecords.map(r => (r.partyId?._id || r.partyId)?.toString()).filter(Boolean));
  
  const additionalParties = [];
  for (const ret of activeRetailers) {
    if (!existingPartyIds.has(ret._id.toString())) {
      additionalParties.push({
        _id: ret._id,
        partyId: ret._id,
        partyType: 'Retailer',
        partyName: ret.name,
        partyCode: ret.code || ret.retailerCode || '',
        contactNumber: ret.phone || ret.contactNumber || '',
        address: ret.address || '',
        creditLimit: ret.creditLimit || 0,
        totalCreditGiven: 0,
        totalPaymentReceived: 0,
        outstandingBalance: 0,
        advanceBalance: 0,
        creditStatus: 'Cleared'
      });
      existingPartyIds.add(ret._id.toString());
    }
  }

  for (const whl of activeWholesalers) {
    if (!existingPartyIds.has(whl._id.toString())) {
      additionalParties.push({
        _id: whl._id,
        partyId: whl._id,
        partyType: 'Wholesaler',
        partyName: whl.name,
        businessName: whl.businessName || '',
        partyCode: whl.code || whl.wholesalerCode || '',
        contactNumber: whl.phone || '',
        address: whl.address || '',
        creditLimit: whl.creditLimit || 0,
        totalCreditGiven: 0,
        totalPaymentReceived: 0,
        outstandingBalance: 0,
        advanceBalance: 0,
        creditStatus: 'Cleared'
      });
      existingPartyIds.add(whl._id.toString());
    }
  }

  // Apply filters to memory-created records
  const filteredAdditional = additionalParties.filter(p => {
    // partyType filter
    if (filters.partyType && p.partyType !== filters.partyType) return false;
    
    // search filter
    if (filters.search) {
      const searchRegex = new RegExp(escapeRegex(filters.search), 'i');
      const nameMatch = p.partyName && searchRegex.test(p.partyName);
      const codeMatch = p.partyCode && searchRegex.test(p.partyCode);
      const businessNameMatch = p.businessName && searchRegex.test(p.businessName);
      if (!nameMatch && !codeMatch && !businessNameMatch) return false;
    }
    
    // creditStatus filter
    if (filters.creditStatus && p.creditStatus !== filters.creditStatus) return false;
    
    // minOutstanding filter
    if (filters.minOutstanding && p.outstandingBalance < parseFloat(filters.minOutstanding)) return false;
    
    return true;
  });

  allRecords = [...allRecords, ...filteredAdditional];
  totalCount = allRecords.length;
  console.log(`[CreditMgmt] Added ${filteredAdditional.length} missing active parties from DB. Total: ${allRecords.length} records`);

  // Sort combined records
  if (sortBy === 'outstandingBalance') {
    allRecords.sort((a, b) => sortOrder * (a.outstandingBalance - b.outstandingBalance));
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
    .populate('partyId', 'name shopName businessName phone route address active')
    .populate('transactions.createdBy', 'name')
    .populate('transactions.collectionId', 'collectionDate driverId status totalCashCollected totalChequeReceived totalCreditGiven')
    .populate('transactions.chequeId', 'chequeNumber bankName amount status chequeDate')
    .lean();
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
 * Get credit summary - live aggregation from CreditLedger (no stale CreditManagement cache)
 */
export const getCreditSummary = async (filters = {}) => {
  const matchQuery = {};
  if (filters.partyType) matchQuery.customerType = filters.partyType;

  // Step 1: Aggregate per-party totals from live CreditLedger.
  // Group by NORMALISED customerName instead of customerId so that a party
  // that has both a Retailer/Wholesaler ID *and* a linked CounterSaleCustomer ID
  // (two separate customerId values in the ledger) is counted ONCE, not twice.
  // This makes the stats-bar totals consistent with the party-list column sums.
  const partyAgg = await CreditLedger.aggregate([
    { $match: matchQuery },
    {
      $group: {
        _id: { $toLower: { $trim: { input: '$customerName' } } },
        given: {
          $sum: { $cond: [{ $eq: ['$transactionType', 'CREDIT_GIVEN'] }, { $abs: '$amount' }, 0] }
        },
        received: {
          $sum: { $cond: [{ $in: ['$transactionType', ['CREDIT_RECEIVED', 'BILL_CANCELLED']] }, { $abs: '$amount' }, 0] }
        },
        bounced: {
          $sum: { $cond: [{ $eq: ['$transactionType', 'CHEQUE_BOUNCE'] }, { $abs: '$amount' }, 0] }
        },
        advanceApplied: {
          $sum: { $cond: [{ $eq: ['$transactionType', 'ADVANCE_APPLIED'] }, { $abs: '$amount' }, 0] }
        },
        // Keep a sample customerId so we can still check blocked-party status
        sampleCustomerId: { $first: '$customerId' }
      }
    }
  ]);

  // Step 2: Fetch blocked party IDs from CreditManagement (manual status, can't derive from ledger)
  const blockedQuery = { creditStatus: 'Blocked' };
  if (filters.partyType) blockedQuery.partyType = filters.partyType;
  const blockedParties = await CreditManagement.find(blockedQuery).select('partyId').lean();
  const blockedIds = new Set(blockedParties.map(p => p.partyId?.toString()).filter(Boolean));

  const totals = {
    totalRecords: partyAgg.length,
    totalOutstanding: 0,
    totalCreditGiven: 0,
    totalPaymentReceived: 0,
    active: { count: 0, outstanding: 0 },
    overdue: { count: 0, outstanding: 0 },
    blocked: { count: 0, outstanding: 0 },
    cleared: { count: 0, outstanding: 0 }
  };

  for (const row of partyAgg) {
    const given = row.given || 0;
    const netReceived = (row.received || 0) - (row.bounced || 0) - (row.advanceApplied || 0);
    const outstanding = given - netReceived;

    totals.totalCreditGiven += given;
    totals.totalPaymentReceived += netReceived;

    if (outstanding > 0.01) {
      totals.totalOutstanding += outstanding;
      const partyIdStr = row.sampleCustomerId?.toString();
      if (partyIdStr && blockedIds.has(partyIdStr)) {
        totals.blocked.count++;
        totals.blocked.outstanding += outstanding;
      } else {
        totals.active.count++;
        totals.active.outstanding += outstanding;
      }
    } else {
      totals.cleared.count++;
    }
  }

  return totals;
};

/**
 * Get per-party comparison: Invoice Report totals vs Party Ledger totals (all-time)
 * Invoice Report method: groups CREDIT_GIVEN by invoiceNumber, then aggregates payments per invoice
 * Party Ledger method: sums all CreditLedger entries per customer
 * Returns parties sorted by mismatch first, then outstanding balance desc
 */
export const getPartyInvoiceTotals = async (filters = {}) => {
  const matchQuery = {};
  if (filters.partyType) matchQuery.customerType = filters.partyType;
  if (filters.search) matchQuery.customerName = { $regex: filters.search, $options: 'i' };

  // ── Phase 1: Invoice Report method ──────────────────────────────────────
  // Find all CREDIT_GIVEN entries with invoice numbers
  const creditGivenQuery = {
    transactionType: 'CREDIT_GIVEN',
    invoiceNumber: { $exists: true, $nin: [null, ''] },
    ...matchQuery
  };
  const creditGivenEntries = await CreditLedger.find(creditGivenQuery)
    .select('customerId customerName customerType invoiceNumber')
    .lean();

  const allInvoiceNumbers = [...new Set(creditGivenEntries.map(e => e.invoiceNumber))];

  // Map invoiceNumber → first customer info (customerId, customerName, customerType)
  const invoiceCustomerMap = new Map();
  for (const entry of creditGivenEntries) {
    if (!invoiceCustomerMap.has(entry.invoiceNumber)) {
      invoiceCustomerMap.set(entry.invoiceNumber, {
        customerId: entry.customerId?.toString() || null,
        customerName: (entry.customerName || '').trim(),
        customerType: entry.customerType
      });
    }
  }

  // Per-invoice balance aggregate (includes all transaction types linked to those invoices)
  let balanceAgg = [];
  if (allInvoiceNumbers.length > 0) {
    balanceAgg = await CreditLedger.aggregate([
      { $match: { invoiceNumber: { $in: allInvoiceNumbers } } },
      {
        $group: {
          _id: '$invoiceNumber',
          totalGiven: { $sum: { $cond: [{ $eq: ['$transactionType', 'CREDIT_GIVEN'] }, { $abs: '$amount' }, 0] } },
          totalReceived: { $sum: { $cond: [{ $in: ['$transactionType', ['CREDIT_RECEIVED', 'BILL_CANCELLED']] }, { $abs: '$amount' }, 0] } },
          bounceReversals: { $sum: { $cond: [{ $eq: ['$transactionType', 'CHEQUE_BOUNCE'] }, { $abs: '$amount' }, 0] } }
        }
      }
    ]);
  }

  // Roll up per-invoice totals into per-customer totals (keyed by customerName lowercase)
  const invoiceByCustomer = new Map();
  for (const row of balanceAgg) {
    const info = invoiceCustomerMap.get(row._id);
    if (!info) continue;
    const key = info.customerName.toLowerCase();
    if (!invoiceByCustomer.has(key)) {
      invoiceByCustomer.set(key, {
        customerId: info.customerId,
        customerName: info.customerName,
        customerType: info.customerType,
        invoiceGiven: 0,
        invoiceReceived: 0,
        invoiceBalance: 0
      });
    }
    const e = invoiceByCustomer.get(key);
    const paidAmount = Math.max(0, (row.totalReceived || 0) - (row.bounceReversals || 0));
    e.invoiceGiven += row.totalGiven || 0;
    e.invoiceReceived += paidAmount;
    e.invoiceBalance += (row.totalGiven || 0) - paidAmount;
  }

  // ── Phase 2: Party Ledger method ─────────────────────────────────────────
  // Aggregate all CreditLedger entries per customer, grouped by customerName.
  // Group by NAME (not customerId) so that a party whose entries span multiple
  // customer IDs (e.g. original Wholesaler ID + linked CounterSaleCustomer ID)
  // is combined into a single row — matching Phase 1's name-keyed invoice map.
  const partyAgg = await CreditLedger.aggregate([
    { $match: matchQuery },
    {
      $group: {
        _id: { customerNameLower: { $toLower: { $trim: { input: { $ifNull: ['$customerName', ''] } } } } },
        customerName: { $first: '$customerName' },
        customerType: { $first: '$customerType' },
        given: { $sum: { $cond: [{ $eq: ['$transactionType', 'CREDIT_GIVEN'] }, { $abs: '$amount' }, 0] } },
        received: { $sum: { $cond: [{ $in: ['$transactionType', ['CREDIT_RECEIVED', 'BILL_CANCELLED']] }, { $abs: '$amount' }, 0] } },
        bounced: { $sum: { $cond: [{ $eq: ['$transactionType', 'CHEQUE_BOUNCE'] }, { $abs: '$amount' }, 0] } }
      }
    }
  ]);

  // ── Phase 3: Combine and compute comparison ───────────────────────────────
  const result = [];
  for (const row of partyAgg) {
    if ((row.given || 0) < 0.01) continue; // skip parties with no credit history
    const customerNameKey = (row._id.customerNameLower || '').trim();
    const netReceived = (row.received || 0) - (row.bounced || 0);
    const outstanding = (row.given || 0) - netReceived;

    const invTotals = invoiceByCustomer.get(customerNameKey) || {
      invoiceGiven: 0, invoiceReceived: 0, invoiceBalance: 0
    };

    const givenDiff = (row.given || 0) - (invTotals.invoiceGiven || 0);
    const receivedDiff = netReceived - (invTotals.invoiceReceived || 0);
    const match = Math.abs(givenDiff) <= 1 && Math.abs(receivedDiff) <= 1;

    result.push({
      customerId: null, // merged across multiple customer IDs — no single ID
      customerName: (row.customerName || '').trim(),
      customerType: row.customerType,
      ledger: {
        given: Math.round((row.given || 0) * 100) / 100,
        received: Math.round(netReceived * 100) / 100,
        outstanding: Math.round(outstanding * 100) / 100
      },
      invoice: {
        given: Math.round((invTotals.invoiceGiven || 0) * 100) / 100,
        received: Math.round((invTotals.invoiceReceived || 0) * 100) / 100,
        balance: Math.round((invTotals.invoiceBalance || 0) * 100) / 100
      },
      match,
      givenDiff: Math.round(givenDiff * 100) / 100,
      receivedDiff: Math.round(receivedDiff * 100) / 100
    });
  }

  // Sort: mismatches first (descending by givenDiff), then by outstanding desc
  result.sort((a, b) => {
    if (!a.match && b.match) return -1;
    if (a.match && !b.match) return 1;
    return (b.ledger.outstanding || 0) - (a.ledger.outstanding || 0);
  });

  const totalParties = result.length;
  const matchCount = result.filter(r => r.match).length;
  const mismatchCount = totalParties - matchCount;

  return {
    parties: result,
    summary: { totalParties, matchCount, mismatchCount }
  };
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

/**
 * Reverse a previously-processed bill cancellation.
 * This removes any CreditLedger entries of type 'BILL_CANCELLED' matching the
 * provided orderNumber / collectionId and removes corresponding transactions
 * from CreditManagement.transactions. Totals are recalculated.
 *
 * data: { counterSaleOrderId, orderNumber, collectionId }
 */
export const reverseBillCancellation = async (data, userId, session = null) => {
  try {
    const { counterSaleOrderId, orderNumber, collectionId } = data || {};
    if (!orderNumber && !counterSaleOrderId && !collectionId) {
      throw new Error('orderNumber or counterSaleOrderId or collectionId required to reverse bill cancellation');
    }

    // 1) Delete matching CreditLedger entries (BILL_CANCELLED)
    // Match common variants of bill-cancel transactionType
    const ledgerFilter = { transactionType: { $in: ['BILL_CANCELLED', 'bill_cancelled', 'Bill Cancelled'] } };
    if (orderNumber) ledgerFilter.invoiceNumber = orderNumber;
    if (collectionId) ledgerFilter.collectionId = collectionId;
    if (counterSaleOrderId) ledgerFilter.referenceId = counterSaleOrderId;

    const CreditLedgerModel = CreditLedger; // alias
    const deleteRes = await CreditLedgerModel.deleteMany(ledgerFilter);

    // 2) Remove matching transactions from any CreditManagement records
    // A bill_cancelled transaction is stored with transactionType 'bill_cancelled'
    // and usually contains description/remarks referencing the order number.
    const txMatch = (tx) => {
      if (!tx) return false;
      const ntype = normalizeTransactionType(tx.transactionType);
      if (ntype !== 'bill_cancelled') return false;
      if (counterSaleOrderId && String(tx.referenceId) === String(counterSaleOrderId)) return true;
      if (orderNumber && String(tx.remarks || tx.description || '').includes(orderNumber)) return true;
      if (collectionId && String(tx.collectionId) === String(collectionId)) return true;
      return false;
    };

    const cms = await CreditManagement.find({ 'transactions.transactionType': { $exists: true } }).lean();
    for (const cm of cms) {
      const origTx = (cm.transactions || []);
      const remaining = origTx.filter(t => !txMatch(t));
      if (remaining.length === origTx.length) continue; // nothing to remove

      // Recalculate totals from remaining transactions
      // Recompute totals using normalized transaction types
      const totalCreditGiven = remaining
        .filter(t => normalizeTransactionType(t.transactionType) === 'Credit Given' || normalizeTransactionType(t.transactionType) === 'Credit Adjustment')
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const totalPaymentReceived = remaining
        .filter(t => {
          const nt = normalizeTransactionType(t.transactionType);
          return nt === 'Payment Received' || nt === 'bill_cancelled';
        })
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);

      // Update the CreditManagement document
      const up = {
        transactions: remaining,
        totalCreditGiven: totalCreditGiven,
        totalPaymentReceived: totalPaymentReceived,
        outstandingBalance: totalCreditGiven - totalPaymentReceived,
        modifiedBy: userId
      };

      await CreditManagement.updateOne({ _id: cm._id }, { $set: up });
    }

    console.log(`♻️ Reversed bill cancellation for order=${orderNumber || counterSaleOrderId || ''} (deleted ${deleteRes.deletedCount} ledger rows)`);
    return { success: true, deletedLedgerRows: deleteRes.deletedCount };
  } catch (error) {
    console.error('Error reversing bill cancellation:', error);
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
  mergeParties,
  processBillCancellation
};
