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
import { partyReport, summarizeParties, partyKey, netReceived, invoiceGroup, roundMoney, uniqueOwner, ledgerPartyStages } from './creditReporting.js';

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

export const getAllCreditRecords = async (filters = {}) => {
  const { rows } = await partyReport(filters);
  const page = Math.max(1, parseInt(filters.page, 10) || 1);
  const limit = Math.max(1, parseInt(filters.limit, 10) || 10000);
  const direction = filters.sortOrder === 'asc' ? 1 : -1;
  rows.sort((a, b) => direction * (filters.sortBy === 'partyName'
    ? a.partyName.localeCompare(b.partyName)
    : a.outstandingBalance - b.outstandingBalance));
  const skip = (page - 1) * limit;
  return {
    creditRecords: rows.slice(skip, skip + limit),
    pagination: { total: rows.length, page, limit, pages: Math.ceil(rows.length / limit) }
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

export const getCreditSummary = async (filters = {}) => {
  const { rows } = await partyReport(filters);
  return summarizeParties(rows);
};

// Use the same bill identity for party comparisons and the invoice report.
// Keep ambiguous references visible until the underlying bills are reviewed.
export const getPartyInvoiceTotals = async (filters = {}) => {
  const { rows, links } = await partyReport(filters);
  const invoices = await CreditLedger.aggregate([
    ...await ledgerPartyStages(),
    { $match: { invoiceNumber: { $exists: true, $nin: [null, ''] } } },
    { $group: invoiceGroup },
    { $match: { hasInvoice: true } }
  ]);
  const byParty = new Map();
  const splitReferences = new Map();
  const inferred = new Map();
  for (const bill of invoices) {
    const keys = new Set(bill.parties.map(p => partyKey(links, p.id, p.name)));
    if (keys.size > 1 && !uniqueOwner(bill)) {
      for (const id of keys) {
        if (!splitReferences.has(id)) splitReferences.set(id, []);
        splitReferences.get(id).push(bill._id);
      }
    }
    const key = partyKey(links, bill.owner.id, bill.owner.name);
    if (bill.receiptInferred) {
      if (!inferred.has(key)) inferred.set(key, []);
      inferred.get(key).push(bill.invoiceNumber);
    }
    const totals = byParty.get(key) || { given: 0, received: 0 };
    totals.given += bill.totalGiven;
    totals.received += netReceived(bill);
    byParty.set(key, totals);
  }
  const parties = rows.filter(r => r.transactionCount || r.storedBalance).map(r => {
    const customerId = r.partyId?._id || r.partyId;
    const key = partyKey(links, customerId, r.partyName);
    const inv = byParty.get(key) || { given: 0, received: 0 };
    const ledger = { given: roundMoney(r.totalCreditGiven), received: roundMoney(r.totalPaymentReceived),
      outstanding: roundMoney(r.outstandingBalance) };
    const invoice = { given: roundMoney(inv.given), received: roundMoney(inv.received),
      balance: roundMoney(inv.given - inv.received) };
    const givenDiff = roundMoney(ledger.given - invoice.given);
    const receivedDiff = roundMoney(ledger.received - invoice.received);
    return {
      customerId, customerName: r.partyName, customerType: r.partyType,
      ledger, invoice, givenDiff, receivedDiff, storedBalance: r.storedBalance,
      splitReferences: splitReferences.get(key), inferredReferences: inferred.get(key),
      match: !r.storedBalance && !splitReferences.has(key) && !givenDiff && !receivedDiff && ledger.outstanding === invoice.balance
    };
  });
  parties.sort((a, b) => Number(a.match) - Number(b.match) || b.ledger.outstanding - a.ledger.outstanding);
  const matchCount = parties.filter(r => r.match).length;
  return { parties, summary: { totalParties: parties.length, matchCount, mismatchCount: parties.length - matchCount } };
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
