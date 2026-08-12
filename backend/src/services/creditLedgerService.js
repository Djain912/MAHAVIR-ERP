/**
 * Credit Ledger Service
 * Handles all credit ledger operations with transaction-based accounting
 */

import CreditLedger from '../models/CreditLedger.js';
import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';
import ChequeManagement from '../models/ChequeManagement.js';
import CounterSaleOrder from '../models/CounterSaleOrder.js';
import CounterSaleCustomer from '../models/CounterSaleCustomer.js';
import CreditManagement from '../models/CreditManagement.js';
import CashCollection from '../models/CashCollection.js';
import Driver from '../models/Driver.js';
import mongoose from 'mongoose';

/**
 * Create a credit ledger entry
 * Automatically calculates running balance
 */
export const createLedgerEntry = async (data) => {
  try {
    const {
      customerId,
      customerName,
      customerType,
      transactionType,
      amount,
      invoiceNumber,
      invoiceDate,
      driverId,
      driverName,
      paymentMode,
      chequeId,
      chequeNumber,
      chequeDate,
      bankName,
      source,
      collectionId,
      managerName,
      description,
      transactionDate,
      createdBy,
      createdAt: createdAtOverride
    } = data;

    // Validate required fields
    if (!customerId) {
      throw new Error('customerId is required');
    }
    if (!customerType || !['Retailer', 'Wholesaler', 'Other'].includes(customerType)) {
      throw new Error('customerType must be either Retailer, Wholesaler, or Other');
    }
    if (!transactionType) {
      throw new Error('transactionType is required');
    }
    if (amount === undefined || amount === null) {
      throw new Error('amount is required');
    }

    // Get current balance
    const previousBalance = await CreditLedger.getCurrentBalance(customerId);
  
  // Calculate new running balance
  // Positive amount = Credit given (increase balance)
  // Negative amount = Credit received (decrease balance)
  const runningBalance = previousBalance + amount;

  // Create ledger entry
  const ledgerEntry = await CreditLedger.create({
    customerId,
    customerName,
    customerType,
    transactionType,
    amount,
    invoiceNumber,
    invoiceDate: invoiceDate || new Date(),
    driverId,
    driverName,
    paymentMode,
    chequeId,
    chequeNumber,
    chequeDate,
    bankName,
    source,
    collectionId,
    managerName: managerName || '',
    runningBalance,
    previousBalance,
    description,
    transactionDate: transactionDate || null,
    createdBy,
    createdAt: createdAtOverride || new Date()
  });

  // Update customer's total credit balance
  const CustomerModel = customerType === 'Retailer' ? Retailer : Wholesaler;
  await CustomerModel.findByIdAndUpdate(customerId, {
    totalCreditBalance: runningBalance,
    lastCreditUpdate: new Date()
  });

  // ============ SYNC TO CASHCOLLECTION.creditAllocations (FOR DRIVER APP) ============
  // When credit is received (negative amount), sync to CashCollection.creditAllocations
  if (transactionType === 'CREDIT_RECEIVED' && amount < 0 && customerId && invoiceNumber) {
    try {
      const receivedAmount = Math.abs(amount);
      
      // Find CashCollections with this customer's credit allocation matching the invoice
      const collections = await CashCollection.find({
        'creditAllocations.shopId': customerId,
        $or: [
          { 'creditAllocations.invoiceNumber': invoiceNumber },
          { 'creditAllocations.billReference.billNumber': invoiceNumber }
        ]
      });

      for (const collection of collections) {
        let updated = false;
        for (const creditAlloc of collection.creditAllocations) {
          // Match by shopId AND (invoiceNumber OR billReference.billNumber)
          const shopIdMatch = creditAlloc.shopId?.toString() === customerId.toString();
          const invoiceMatch = creditAlloc.invoiceNumber === invoiceNumber ||
                               creditAlloc.billReference?.billNumber === invoiceNumber;
          
          if (shopIdMatch && invoiceMatch) {
            // Update receivedAmount
            creditAlloc.receivedAmount = (creditAlloc.receivedAmount || 0) + receivedAmount;
            updated = true;
            console.log(`📝 [createLedgerEntry] Synced CashCollection creditAllocation: ${creditAlloc.shopName} - Invoice ${invoiceNumber}, Received: ₹${creditAlloc.receivedAmount}`);
          }
        }
        
        if (updated) {
          await collection.save();
        }
      }
    } catch (syncError) {
      console.error(`⚠️ [createLedgerEntry] Failed to sync to CashCollection:`, syncError.message);
      // Don't throw - just log warning, ledger entry is still valid
    }
  }
  // ============ END SYNC TO CASHCOLLECTION ============

  return ledgerEntry;
  } catch (error) {
    console.error('[CreditLedgerService] Error creating ledger entry:', error.message);
    console.error('[CreditLedgerService] Data received:', JSON.stringify(data, null, 2));
    throw error;
  }
};

/**
 * Resolve all linked customer IDs (CounterSaleCustomer ↔ Retailer/Wholesaler)
 * Returns array of ObjectIds that all refer to the same physical customer
 * OPTIMIZED: all DB lookups run in parallel via Promise.all
 */
const resolveAllLinkedCustomerIds = async (customerId) => {
  let objectIdCustomerId;
  try {
    objectIdCustomerId = new mongoose.Types.ObjectId(customerId);
  } catch (e) {
    return [customerId];
  }

  const allIds = [objectIdCustomerId];
  const addedIdSet = new Set([objectIdCustomerId.toString()]);

  try {
    // Run all four parallel lookups at once instead of sequentially.
    // csReverseLinks is the bidirectional lookup: find any CS customer that
    // declares this ID as their originalCustomerId — this catches cases where
    // the Retailer/Wholesaler document does NOT have counterSaleCustomerId set
    // (one-directional / stale link) but the CS customer still points back.
    const [csCustomer, retailer, wholesaler, csReverseLinks] = await Promise.all([
      CounterSaleCustomer.findById(objectIdCustomerId).lean(),
      Retailer.findById(objectIdCustomerId).lean(),
      Wholesaler.findById(objectIdCustomerId).lean(),
      CounterSaleCustomer.find({ originalCustomerId: objectIdCustomerId }).select('_id').lean()
    ]);

    // CollectIDs or phone numbers that need a second-level lookup
    const directIds = [];
    const phoneQueries = []; // { phone, type }

    // Add all CS customers that claim this party as their original (reverse direction)
    for (const cs of csReverseLinks) {
      const idStr = cs._id.toString();
      if (!addedIdSet.has(idStr)) { allIds.push(cs._id); addedIdSet.add(idStr); }
    }

    if (csCustomer) {
      if (csCustomer.originalCustomerId) {
        const origId = csCustomer.originalCustomerId.toString();
        if (!addedIdSet.has(origId)) { allIds.push(new mongoose.Types.ObjectId(origId)); addedIdSet.add(origId); }
      } else if (csCustomer.phone) {
        phoneQueries.push({ phone: csCustomer.phone, source: 'cs' });
      }
    }
    if (retailer) {
      if (retailer.counterSaleCustomerId && !addedIdSet.has(retailer.counterSaleCustomerId.toString())) {
        allIds.push(new mongoose.Types.ObjectId(retailer.counterSaleCustomerId));
        addedIdSet.add(retailer.counterSaleCustomerId.toString());
      } else if (!retailer.counterSaleCustomerId && retailer.phone) {
        phoneQueries.push({ phone: retailer.phone, source: 'retailer' });
      }
    }
    if (wholesaler) {
      if (wholesaler.counterSaleCustomerId && !addedIdSet.has(wholesaler.counterSaleCustomerId.toString())) {
        allIds.push(new mongoose.Types.ObjectId(wholesaler.counterSaleCustomerId));
        addedIdSet.add(wholesaler.counterSaleCustomerId.toString());
      } else if (!wholesaler.counterSaleCustomerId && wholesaler.phone) {
        phoneQueries.push({ phone: wholesaler.phone, source: 'wholesaler' });
      }
    }

    // Second-level phone lookups — all in parallel
    if (phoneQueries.length > 0) {
      const uniquePhones = [...new Set(phoneQueries.map(q => q.phone))];
      const phoneSrc = phoneQueries[0].source;
      const [retByPhones, whlByPhones, csByPhones] = await Promise.all([
        phoneSrc !== 'retailer' ? Retailer.find({ phone: { $in: uniquePhones } }).lean() : Promise.resolve([]),
        phoneSrc !== 'wholesaler' ? Wholesaler.find({ phone: { $in: uniquePhones } }).lean() : Promise.resolve([]),
        phoneSrc !== 'cs' ? CounterSaleCustomer.find({ phone: { $in: uniquePhones } }).lean() : Promise.resolve([])
      ]);
      for (const r of [...retByPhones, ...whlByPhones, ...csByPhones]) {
        const idStr = r._id.toString();
        if (!addedIdSet.has(idStr)) { allIds.push(r._id); addedIdSet.add(idStr); }
      }
    }
  } catch (err) {
    console.warn('[resolveAllLinkedCustomerIds] Error:', err.message);
  }

  return allIds;
};

/**
 * Get customer's ledger with filters
 */
export const getCustomerLedger = async (customerId, filters = {}) => {
  // Ensure customerId is a valid ObjectId for queries
  let objectIdCustomerId;
  try {
    objectIdCustomerId = new mongoose.Types.ObjectId(customerId);
  } catch (e) {
    console.warn('[getCustomerLedger] customerId is not a valid ObjectId:', customerId);
    objectIdCustomerId = null;
  }

  // Build list of all linked IDs for this customer
  // A Retailer/Wholesaler may have a linked CounterSaleCustomer and vice versa
  const allCustomerIds = await resolveAllLinkedCustomerIds(customerId);
  
  console.log(`[getCustomerLedger] Querying with ${allCustomerIds.length} customer ID(s):`, allCustomerIds.map(id => id.toString()));

  const query = allCustomerIds.length > 1
    ? { customerId: { $in: allCustomerIds } }
    : (objectIdCustomerId ? { customerId: objectIdCustomerId } : { customerId });

  // Apply filters
  if (filters.startDate || filters.endDate) {
    query.createdAt = {};
    if (filters.startDate) query.createdAt.$gte = new Date(filters.startDate);
    if (filters.endDate) query.createdAt.$lte = new Date(filters.endDate);
  }

  if (filters.transactionType) {
    query.transactionType = filters.transactionType;
  }

  if (filters.driverId) {
    query.driverId = filters.driverId;
  }

  if (filters.invoiceNumber) {
    query.invoiceNumber = filters.invoiceNumber;
  }

  if (filters.source) {
    query.source = filters.source;
  }

  console.log('[getCustomerLedger] Query:', JSON.stringify(query));

  // Single source of truth: CreditLedger ONLY.
  // No more merging legacy CreditManagement embedded transactions.
  const ledger = await CreditLedger.find(query)
    .sort({ createdAt: -1 })
    .limit(5000)
    .populate('driverId', 'name phone')
    .populate('chequeId', 'chequeNumber bankName status')
    .populate('createdBy', 'name')
    .lean();

  console.log(`[getCustomerLedger] CreditLedger entries found: ${ledger.length}`);

  // Compute totals from CreditLedger entries — same formula as party list
  // live reconciliation and invoice report, ensuring all 3 views match.
  const totalCreditGiven = ledger
    .filter(entry => entry.transactionType === 'CREDIT_GIVEN')
    .reduce((sum, entry) => sum + Math.abs(entry.amount), 0);

  const totalPayments = ledger
    .filter(entry => entry.transactionType === 'CREDIT_RECEIVED' || entry.transactionType === 'BILL_CANCELLED')
    .reduce((sum, entry) => sum + Math.abs(entry.amount), 0);

  const totalBounced = ledger
    .filter(entry => entry.transactionType === 'CHEQUE_BOUNCE')
    .reduce((sum, entry) => sum + Math.abs(entry.amount), 0);

  // ADVANCE_APPLIED entries are positive offsets that cancel out advance-backed CREDIT_RECEIVED
  // entries to prevent double-counting (advance was already received as unallocated payment).
  const totalAdvanceApplied = ledger
    .filter(entry => entry.transactionType === 'ADVANCE_APPLIED')
    .reduce((sum, entry) => sum + Math.abs(entry.amount), 0);

  const totalCreditReceived = totalPayments - totalBounced - totalAdvanceApplied;
  const currentBalance = totalCreditGiven - totalCreditReceived;

  return {
    ledger,
    currentBalance,
    totalEntries: ledger.length,
    totalCreditGiven,
    totalCreditReceived
  };
};

/**
 * Get invoice-wise credit details
 */
export const getInvoiceDetails = async (invoiceNumber) => {
  return await CreditLedger.getInvoiceBalance(invoiceNumber);
};

/**
 * Get driver-wise credit summary
 */
export const getDriverWiseCreditSummary = async (driverId, filters = {}) => {
  const query = { driverId };

  if (filters.startDate || filters.endDate) {
    query.createdAt = {};
    if (filters.startDate) query.createdAt.$gte = new Date(filters.startDate);
    if (filters.endDate) query.createdAt.$lte = new Date(filters.endDate);
  }

  const summary = await CreditLedger.aggregate([
    { $match: query },
    {
      $group: {
        _id: '$transactionType',
        count: { $sum: 1 },
        totalAmount: { $sum: { $abs: '$amount' } }
      }
    }
  ]);

  // Get detailed ledger
  const ledger = await CreditLedger.find(query)
    .sort({ createdAt: -1 })
    .limit(2000)
    .populate('customerId', 'name shopName businessName phone route')
    .populate('chequeId', 'chequeNumber bankName status')
    .lean();

  return {
    summary,
    ledger,
    driverId
  };
};

/**
 * Handle cheque bounce - Create reversal entries
 */
export const handleChequeBounce = async (chequeId, bounceData) => {
  const { bounceReason, bounceDate = new Date(), bouncedBy } = bounceData;

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Get cheque details
    const cheque = await ChequeManagement.findById(chequeId)
      .populate('creditLedgerEntries')
      .session(session);

    if (!cheque) {
      throw new Error('Cheque not found');
    }

    if (cheque.status === 'Bounced') {
      throw new Error('Cheque is already marked as bounced');
    }

    const reversalEntries = [];

    // If cheque has allocations (multiple invoices)
    if (cheque.allocations && cheque.allocations.length > 0) {
      for (const allocation of cheque.allocations) {
        // Create reversal entry (add credit back)
        const reversalEntry = await createLedgerEntry({
          customerId: allocation.customerId,
          customerName: allocation.customerName,
          customerType: allocation.customerType,
          transactionType: 'CHEQUE_BOUNCE',
          amount: allocation.amount, // Positive amount (adding back to credit)
          invoiceNumber: allocation.invoiceNumber,
          driverId: cheque.driverId,
          paymentMode: 'CHEQUE',
          chequeId: cheque._id,
          chequeNumber: cheque.chequeNumber,
          bankName: cheque.bankName,
          source: 'CHEQUE_BOUNCE',
          collectionId: cheque.collectionId,
          description: `Cheque bounce reversal - ${bounceReason}`,
          createdBy: bouncedBy
        });

        reversalEntries.push(reversalEntry);
      }
    } else {
      // Single customer cheque (legacy)
      const customerId = cheque.retailerId || cheque.wholesalerId;
      const customerType = cheque.retailerId ? 'Retailer' : 'Wholesaler';
      
      if (customerId) {
        const reversalEntry = await createLedgerEntry({
          customerId,
          customerName: cheque.retailerName,
          customerType,
          transactionType: 'CHEQUE_BOUNCE',
          amount: cheque.amount,
          driverId: cheque.driverId,
          paymentMode: 'CHEQUE',
          chequeId: cheque._id,
          chequeNumber: cheque.chequeNumber,
          bankName: cheque.bankName,
          source: 'CHEQUE_BOUNCE',
          collectionId: cheque.collectionId,
          description: `Cheque bounce reversal - ${bounceReason}`,
          createdBy: bouncedBy
        });

        reversalEntries.push(reversalEntry);
      }
    }

    // Update cheque status
    cheque.status = 'Bounced';
    cheque.bouncedAt = bounceDate;
    cheque.bounceReason = bounceReason;
    cheque.bouncedBy = bouncedBy;
    cheque.creditLedgerEntries.push(...reversalEntries.map(e => e._id));
    await cheque.save({ session });

    await session.commitTransaction();

    return {
      cheque,
      reversalEntries
    };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Get overall credit summary
 */
export const getCreditSummary = async (filters = {}) => {
  const query = {};

  if (filters.startDate || filters.endDate) {
    query.createdAt = {};
    if (filters.startDate) query.createdAt.$gte = new Date(filters.startDate);
    if (filters.endDate) query.createdAt.$lte = new Date(filters.endDate);
  }

  if (filters.customerType) {
    query.customerType = filters.customerType;
  }

  // Get aggregated data
  const summary = await CreditLedger.aggregate([
    { $match: query },
    {
      $group: {
        _id: {
          customerId: '$customerId',
          customerName: '$customerName',
          customerType: '$customerType'
        },
        totalCreditGiven: {
          $sum: {
            $cond: [
              { $eq: ['$transactionType', 'CREDIT_GIVEN'] },
              { $abs: '$amount' },
              0
            ]
          }
        },
        totalCreditReceived: {
          $sum: {
            $cond: [
              { $eq: ['$transactionType', 'CREDIT_RECEIVED'] },
              { $abs: '$amount' },
              0
            ]
          }
        },
        totalBounces: {
          $sum: {
            $cond: [
              { $eq: ['$transactionType', 'CHEQUE_BOUNCE'] },
              { $abs: '$amount' },
              0
            ]
          }
        },
        currentBalance: { $last: '$runningBalance' },
        lastTransaction: { $max: '$createdAt' }
      }
    },
    {
      $project: {
        customerId: '$_id.customerId',
        customerName: '$_id.customerName',
        customerType: '$_id.customerType',
        totalCreditGiven: 1,
        totalCreditReceived: 1,
        totalBounces: 1,
        netBalance: {
          $subtract: [
            '$totalCreditGiven',
            { $subtract: ['$totalCreditReceived', '$totalBounces'] }
          ]
        },
        lastTransaction: 1,
        _id: 0
      }
    },
    { $sort: { netBalance: -1 } }
  ]);

  return summary;
};

/**
 * Get all invoices with outstanding balances
 */
export const getOutstandingInvoices = async (filters = {}) => {
  const query = {};

  if (filters.customerId) {
    const allIds = await resolveAllLinkedCustomerIds(filters.customerId);
    query.customerId = allIds.length > 1 ? { $in: allIds } : (() => { try { return new mongoose.Types.ObjectId(filters.customerId); } catch (e) { return filters.customerId; } })();
  }
  if (filters.customerType && !query.customerId?.$in) {
    query.customerType = filters.customerType;
  }

  // Single aggregate computes all invoice balances at once (replaces N × getInvoiceBalance)
  const balanceAgg = await CreditLedger.aggregate([
    { $match: { ...query, invoiceNumber: { $exists: true, $ne: null, $ne: '' } } },
    {
      $group: {
        _id: '$invoiceNumber',
        totalGiven: { $sum: { $cond: [{ $eq: ['$transactionType', 'CREDIT_GIVEN'] }, { $abs: '$amount' }, 0] } },
        totalReceived: { $sum: { $cond: [{ $in: ['$transactionType', ['CREDIT_RECEIVED', 'BILL_CANCELLED']] }, { $abs: '$amount' }, 0] } },
        bounceReversals: { $sum: { $cond: [{ $eq: ['$transactionType', 'CHEQUE_BOUNCE'] }, { $abs: '$amount' }, 0] } },
        invoiceNumber: { $first: '$invoiceNumber' }
      }
    }
  ]);

  return balanceAgg
    .map(b => {
      const paidAmount = Math.max(0, b.totalReceived - b.bounceReversals);
      const remaining = Math.max(0, b.totalGiven - paidAmount);
      return { invoiceNumber: b._id, totalAmount: b.totalGiven, paidAmount, remainingBalance: remaining };
    })
    .filter(inv => inv.remainingBalance > 0);
};

/**
 * Get fully paid invoices (for history/reference)
 */
export const getPaidInvoices = async (filters = {}) => {
  const query = {};

  if (filters.customerId) {
    const allIds = await resolveAllLinkedCustomerIds(filters.customerId);
    query.customerId = allIds.length > 1 ? { $in: allIds } : (() => { try { return new mongoose.Types.ObjectId(filters.customerId); } catch (e) { return filters.customerId; } })();
  }
  if (filters.customerType && !query.customerId?.$in) {
    query.customerType = filters.customerType;
  }

  // Single aggregate (replaces N × getInvoiceBalance)
  const balanceAgg = await CreditLedger.aggregate([
    { $match: { ...query, invoiceNumber: { $exists: true, $ne: null, $ne: '' } } },
    {
      $group: {
        _id: '$invoiceNumber',
        totalGiven: { $sum: { $cond: [{ $eq: ['$transactionType', 'CREDIT_GIVEN'] }, { $abs: '$amount' }, 0] } },
        totalReceived: { $sum: { $cond: [{ $in: ['$transactionType', ['CREDIT_RECEIVED', 'BILL_CANCELLED']] }, { $abs: '$amount' }, 0] } },
        bounceReversals: { $sum: { $cond: [{ $eq: ['$transactionType', 'CHEQUE_BOUNCE'] }, { $abs: '$amount' }, 0] } }
      }
    }
  ]);

  return balanceAgg
    .map(b => {
      const paidAmount = Math.max(0, b.totalReceived - b.bounceReversals);
      const remaining = Math.max(0, b.totalGiven - paidAmount);
      return { invoiceNumber: b._id, totalAmount: b.totalGiven, paidAmount, remainingBalance: remaining };
    })
    .filter(inv => inv.remainingBalance === 0);
};

/**
 * Allocate payment to one or more invoices
 * Supports cash, cheque, or online payment across multiple invoices
 * 
 * @param {Object} paymentData - Payment details
 * @param {string} paymentData.customerId - Customer ID
 * @param {string} paymentData.customerName - Customer name
 * @param {string} paymentData.customerType - 'Retailer' or 'Wholesaler'
 * @param {string} paymentData.paymentMode - 'CASH', 'CHEQUE', or 'ONLINE'
 * @param {number} paymentData.totalAmount - Total payment amount
 * @param {Array} paymentData.allocations - Array of {invoiceNumber, amount} pairs
 * @param {Object} paymentData.chequeDetails - If cheque: {chequeNumber, chequeDate, bankName}
 * @param {string} paymentData.source - Source of payment (e.g., 'COLLECTION_BIFURCATION', 'MANUAL_ADJUSTMENT')
 * @param {string} paymentData.createdBy - User ID creating this entry
 */
export const allocatePaymentToInvoices = async (paymentData) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {
      customerId,
      customerName,
      customerType,
      paymentMode,
      totalAmount,
      allocations,
      chequeDetails,
      denominations, // NEW: Cash denominations for counter sale payments
      paymentDate,   // NEW: Custom payment date for ICICI/UNION bank payments
      advanceToApply, // NEW: Amount of advance balance being applied to invoices
      driverId,
      driverName,
      source,
      collectionId,
      description,
      createdBy
    } = paymentData;

    // Credit Management / Party-wise payments must never be attributed to a driver.
    const isManualAdminPayment = (source || 'MANUAL_ADJUSTMENT') === 'MANUAL_ADJUSTMENT';
    const effectiveDriverId = isManualAdminPayment ? null : driverId;
    const effectiveDriverName = isManualAdminPayment ? 'Admin Entry' : driverName;

    console.log('[allocatePaymentToInvoices] Received paymentData:', {
      customerId, paymentMode, totalAmount,
      allocations: allocations?.length,
      hasDenominations: !!denominations,
      denominations: denominations,
      paymentDate: paymentDate,
      paymentDateType: typeof paymentDate
    });
    
    // Parse paymentDate if it's a string
    const parsedPaymentDate = paymentDate ? new Date(paymentDate) : null;
    console.log('[allocatePaymentToInvoices] Parsed paymentDate:', parsedPaymentDate);

    // Validate inputs
    if (!customerId || !customerType) {
      throw new Error('Customer ID and type are required');
    }
    // allocations can be empty — entire amount goes as advance/unallocated
    const safeAllocations = Array.isArray(allocations) ? allocations : [];
    const advanceApplied = parseFloat(advanceToApply || 0); // existing advance balance consumed
    if (!paymentMode || !['CASH', 'CHEQUE', 'ONLINE', 'ICICI', 'UNION', 'OTHER'].includes(paymentMode)) {
      throw new Error('Valid payment mode (CASH, CHEQUE, ICICI, UNION, OTHER) is required');
    }
    if ((totalAmount || 0) < 0) {
      throw new Error('Payment amount cannot be negative');
    }
    if ((totalAmount || 0) === 0 && advanceApplied === 0) {
      throw new Error('Either a new payment amount or advance to apply is required');
    }

    // Calculate total covered by this payment (new cash + advance)
    const totalCovered = parseFloat(totalAmount || 0) + advanceApplied;
    // Total being allocated to specific invoices
    const totalAllocated = safeAllocations.reduce((sum, a) => sum + parseFloat(a.amount || 0), 0);
    // Any unallocated remainder of the NEW CASH goes as advance balance top-up
    const advanceAmount = Math.max(0, parseFloat(totalAmount || 0) - totalAllocated);

    if (totalAllocated > totalCovered + 0.01) {
      throw new Error(
        `Total allocated (₹${totalAllocated}) exceeds payment (₹${totalAmount}) + advance applied (₹${advanceApplied})`
      );
    }

    // Validate each invoice has sufficient balance
    for (const allocation of safeAllocations) {
      const invoiceBalance = await CreditLedger.getInvoiceBalance(allocation.invoiceNumber);
      if (!invoiceBalance) {
        throw new Error(`Invoice ${allocation.invoiceNumber} not found`);
      }
      if (invoiceBalance.remainingBalance < allocation.amount) {
        throw new Error(
          `Cannot allocate ₹${allocation.amount} to invoice ${allocation.invoiceNumber}. ` +
          `Remaining balance is only ₹${invoiceBalance.remainingBalance}`
        );
      }
    }

    // NOTE: Allow multiple manual payments for the same invoice/amount.

    const createdEntries = [];
    let chequeRecord = null;

    // If payment is by cheque, create cheque record first
    if (paymentMode === 'CHEQUE' && chequeDetails) {
      chequeRecord = await ChequeManagement.create([{
        chequeNumber: chequeDetails.chequeNumber,
        amount: totalAmount,
        depositDate: chequeDetails.chequeDate || new Date(),
        bankName: chequeDetails.bankName,
        retailerId: customerType === 'Retailer' ? customerId : null,
        wholesalerId: customerType === 'Wholesaler' ? customerId : null,
        retailerName: customerName,
        shopType: customerType,
        driverId: effectiveDriverId,
        collectionId,
        source: 'Credit Recovery',
        status: 'Pending',
        allocations: safeAllocations.map(a => ({
          invoiceNumber: a.invoiceNumber,
          amount: a.amount,
          customerId,
          customerName,
          customerType
        }))
      }], { session });
      
      chequeRecord = chequeRecord[0];
    }

    // If payment is by CASH, record to CashCollection with denominations
    if (paymentMode === 'CASH') {
      try {
        const mergeDenominations = (existing = [], incoming = []) => {
          const merged = [...(existing || [])].map(d => ({
            noteValue: d.noteValue,
            noteCount: d.noteCount || 0,
            totalValue: d.totalValue || 0
          }));

          for (const next of incoming || []) {
            const match = merged.find(d => d.noteValue === next.noteValue);
            if (match) {
              match.noteCount += next.noteCount || 0;
              match.totalValue += next.totalValue || 0;
            } else {
              merged.push({
                noteValue: next.noteValue,
                noteCount: next.noteCount || 0,
                totalValue: next.totalValue || 0
              });
            }
          }

          return merged;
        };

        // Get today's date for collection
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        // Always keep Credit Management cash in a dedicated credit-payment collection
        // so it never gets merged into a driver's regular collection.
        let cashCollection = await CashCollection.findOne({
          collectionDate: { $gte: today, $lt: tomorrow },
          isCreditPaymentCollection: true
        }).sort({ createdAt: -1 }).session(session);

        // Get a driver for association (fallback to any driver)
        let driver = await Driver.findOne({ isActive: true }).session(session);
        if (!driver) {
          driver = await Driver.findOne().session(session);
        }

        // Process denominations if provided (new simplified format with totalCoins)
        let denominationArray = [];
        let denominationTotal = 0;
        let coinsTotal = 0;
        
        if (denominations && typeof denominations === 'object') {
          // New simplified format: note2000, note500, note200, note100, note50, note20, note10, totalCoins
          const denomMap = {
            'note2000': 2000, 'note500': 500, 'note200': 200, 'note100': 100,
            'note50': 50, 'note20': 20, 'note10': 10
          };

          for (const [key, rawCount] of Object.entries(denominations)) {
            const numericCount = Number(rawCount) || 0;
            if (key === 'totalCoins') {
              // totalCoins is already an amount, not a note count
              if (numericCount !== 0) {
                coinsTotal = numericCount;
                denominationTotal += numericCount;
              }
              continue;
            }

            if (denomMap[key] && numericCount !== 0) {
              const value = denomMap[key];
              const lineTotal = value * numericCount;
              denominationTotal += lineTotal;
              denominationArray.push({
                noteValue: value,
                noteCount: numericCount,
                totalValue: lineTotal
              });
            }
          }
          console.log(`📝 Credit Payment - Denominations processed: Notes ₹${denominationTotal - coinsTotal}, Coins ₹${coinsTotal}, Total ₹${denominationTotal}`);
          console.log(`📝 Denomination Array:`, JSON.stringify(denominationArray));
        }

        // Create new collection if none exists
        if (!cashCollection) {
          if (!driver) {
            throw new Error('No driver found to attach credit payment cash collection');
          }
          console.log(`📝 Creating new CashCollection for credit payment`);
          const safeShopType = ['Retailer', 'Wholesaler', 'Other'].includes(customerType) ? customerType : 'Other';

          cashCollection = new CashCollection({
            driverId: driver._id,
            driverName: 'Admin Entry',
            collectionDate: today,
            status: 'Submitted',
            isCreditPaymentCollection: true, // ✅ Mark as credit payment collection
            denominations: denominationArray,
            coins: coinsTotal,
            totalCashCollected: denominationTotal || totalAmount,
            totalCollected: totalAmount,
            grandTotals: {
              totalExpected: 0,
              totalCashCollected: denominationTotal || totalAmount,
              totalCollected: totalAmount
            },
            commonCollection: {
              creditReceivedCash: totalAmount,
              creditReceivedCheque: 0,
              totalCreditReceived: totalAmount,
              creditReceivedCashDenominations: denominationArray,
              creditReceivedCashCoins: coinsTotal,
              combinedCashDenominations: denominationArray,
              combinedCashCoins: coinsTotal,
              combinedCashTotal: denominationTotal || totalAmount,
              notes: description || 'Manual Entry by Admin - Credit Payment Received'
            },
            creditReceivedAllocations: safeAllocations.map((a) => ({
              shopId: customerId,
              shopName: customerName,
              shopType: safeShopType,
              cashAmount: parseFloat(a.amount || 0),
              chequeAmount: 0,
              invoiceNumber: a.invoiceNumber,
              remarks: description || `Credit cash received for invoice ${a.invoiceNumber}`
            })),
            // Add credit payment entry
            creditPayments: [{
              invoiceNumber: safeAllocations.map(a => a.invoiceNumber).filter(Boolean).join(', ') || 'Advance Payment',
              customerName,
              customerType: ['Retailer', 'Wholesaler', 'Other', 'Counter Sale'].includes(customerType) ? customerType : 'Other',
              amount: totalAmount,
              denominations: denominationArray,
              coins: coinsTotal,
              paymentDate: new Date(),
              description: description || 'Manual Entry by Admin - Credit Payment Received'
            }],
            submittedAt: new Date()
          });
          await cashCollection.save({ session });
          console.log(`✅ Created new CashCollection ${cashCollection._id} with denominations (isCreditPaymentCollection=true)`);
        } else if (cashCollection) {
          // UPDATE EXISTING COLLECTION - Add denominations to root level
          console.log(`📝 Updating existing CashCollection ${cashCollection._id}`);
          
          // Merge denominations with existing ones
          const existingDenoms = cashCollection.denominations || [];
          for (const newDenom of denominationArray) {
            const existing = existingDenoms.find(d => d.noteValue === newDenom.noteValue);
            if (existing) {
              existing.noteCount = (existing.noteCount || 0) + newDenom.noteCount;
              existing.totalValue = (existing.totalValue || 0) + newDenom.totalValue;
            } else {
              existingDenoms.push({
                noteValue: newDenom.noteValue,
                noteCount: newDenom.noteCount,
                totalValue: newDenom.totalValue
              });
            }
          }
          
          // Update collection
          cashCollection.denominations = existingDenoms;
          cashCollection.coins = (cashCollection.coins || 0) + coinsTotal;
          cashCollection.totalCashCollected = (cashCollection.totalCashCollected || 0) + (denominationTotal || totalAmount);
          cashCollection.totalCollected = (cashCollection.totalCollected || 0) + totalAmount;
          
          // Update grandTotals
          if (!cashCollection.grandTotals) {
            cashCollection.grandTotals = {};
          }
          cashCollection.grandTotals.totalCashCollected = (cashCollection.grandTotals.totalCashCollected || 0) + (denominationTotal || totalAmount);
          cashCollection.grandTotals.totalCollected = (cashCollection.grandTotals.totalCollected || 0) + totalAmount;
          
          // Add to credit payments array (or create if doesn't exist)
          if (!cashCollection.creditPayments) {
            cashCollection.creditPayments = [];
          }
          cashCollection.driverName = 'Admin Entry';
          cashCollection.creditPayments.push({
            invoiceNumber: safeAllocations.map(a => a.invoiceNumber).filter(Boolean).join(', ') || 'Advance Payment',
            customerName,
            customerType: ['Retailer', 'Wholesaler', 'Other', 'Counter Sale'].includes(customerType) ? customerType : 'Other',
            amount: totalAmount,
            denominations: denominationArray,
            coins: coinsTotal,
            paymentDate: new Date(),
            description: description || 'Manual Entry by Admin - Credit Payment Received'
          });

          // Update commonCollection credit-received cash so it appears in cash collection screens
          if (!cashCollection.commonCollection) {
            cashCollection.commonCollection = {};
          }

          cashCollection.commonCollection.creditReceivedCash = (cashCollection.commonCollection.creditReceivedCash || 0) + totalAmount;
          cashCollection.commonCollection.totalCreditReceived = (cashCollection.commonCollection.totalCreditReceived || 0) + totalAmount;
          cashCollection.commonCollection.creditReceivedCashCoins = (cashCollection.commonCollection.creditReceivedCashCoins || 0) + coinsTotal;
          cashCollection.commonCollection.creditReceivedCashDenominations = mergeDenominations(
            cashCollection.commonCollection.creditReceivedCashDenominations || [],
            denominationArray
          );
          cashCollection.commonCollection.combinedCashCoins = (cashCollection.commonCollection.combinedCashCoins || 0) + coinsTotal;
          cashCollection.commonCollection.combinedCashDenominations = mergeDenominations(
            cashCollection.commonCollection.combinedCashDenominations || [],
            denominationArray
          );
          cashCollection.commonCollection.combinedCashTotal = (cashCollection.commonCollection.combinedCashTotal || 0) + (denominationTotal || totalAmount);

          // Keep detailed credit-received allocations for admin visibility
          if (!cashCollection.creditReceivedAllocations) {
            cashCollection.creditReceivedAllocations = [];
          }
          const safeShopType = ['Retailer', 'Wholesaler', 'Other'].includes(customerType) ? customerType : 'Other';
          for (const alloc of safeAllocations) {
            cashCollection.creditReceivedAllocations.push({
              shopId: customerId,
              shopName: customerName,
              shopType: safeShopType,
              cashAmount: parseFloat(alloc.amount || 0),
              chequeAmount: 0,
              invoiceNumber: alloc.invoiceNumber,
              remarks: description || `Credit cash received for invoice ${alloc.invoiceNumber}`
            });
          }
          
          cashCollection.markModified('denominations');
          cashCollection.markModified('grandTotals');
          cashCollection.markModified('creditPayments');
          cashCollection.markModified('commonCollection');
          cashCollection.markModified('creditReceivedAllocations');
          await cashCollection.save({ session });
          
          console.log(`✅ Updated CashCollection ${cashCollection._id}:`);
          console.log(`   - Added ${denominationArray.length} denominations, coins: ₹${coinsTotal}`);
          console.log(`   - New totalCashCollected: ₹${cashCollection.totalCashCollected}`);
          console.log(`   - Updated denominations:`, JSON.stringify(cashCollection.denominations));
        }
      } catch (cashError) {
        console.error('⚠️ Failed to record cash to CashCollection:', cashError);
        console.error('⚠️ Error details:', cashError.message);
        // CASH payments must always be reflected in Cash Collections.
        // Abort the full transaction to prevent ledger/cash mismatch.
        throw new Error(`Failed to record cash payment in Cash Collection: ${cashError.message}`);
      }
    }

    // Create ledger entries for each invoice allocation
    for (const allocation of safeAllocations) {
      // Determine the transaction date - use parsedPaymentDate for ICICI/UNION, otherwise null (will use createdAt)
      const transactionDate = (paymentMode === 'ICICI' || paymentMode === 'UNION' || paymentMode === 'OTHER') && parsedPaymentDate
        ? parsedPaymentDate
        : null;
      
      console.log('[allocatePaymentToInvoices] Creating entry with transactionDate:', transactionDate);
      
      const ledgerEntry = await CreditLedger.create([{
        customerId,
        customerName,
        customerType,
        transactionType: 'CREDIT_RECEIVED',
        amount: -parseFloat(allocation.amount), // Negative = payment received
        invoiceNumber: allocation.invoiceNumber,
        driverId: effectiveDriverId,
        driverName: effectiveDriverName,
        paymentMode,
        chequeId: chequeRecord?._id,
        chequeNumber: chequeDetails?.chequeNumber,
        chequeDate: chequeDetails?.chequeDate,
        bankName: chequeDetails?.bankName,
        source: source || 'MANUAL_ADJUSTMENT',
        collectionId,
        runningBalance: 0, // Will be calculated
        previousBalance: 0, // Will be calculated
        transactionDate, // Custom date for ICICI/UNION payments
        description: description || `Payment allocated to invoice ${allocation.invoiceNumber}`,
        createdBy
      }], { session });

      createdEntries.push(ledgerEntry[0]);

      // Update cheque allocation with ledger entry ID
      if (chequeRecord) {
        const allocIndex = chequeRecord.allocations.findIndex(
          a => a.invoiceNumber === allocation.invoiceNumber
        );
        if (allocIndex >= 0) {
          chequeRecord.allocations[allocIndex].creditLedgerEntryId = ledgerEntry[0]._id;
        }
      }
    }

    // === UNALLOCATED REMAINDER: goes as advance top-up ===
    // If new cash > total allocated to invoices, the surplus goes as advance
    if (advanceAmount > 0.01) {
      const transactionDate = (paymentMode === 'ICICI' || paymentMode === 'UNION' || paymentMode === 'OTHER') && parsedPaymentDate
        ? parsedPaymentDate : null;
      const advanceEntry = await CreditLedger.create([{
        customerId, customerName, customerType,
        transactionType: 'CREDIT_RECEIVED',
        amount: -advanceAmount,
        invoiceNumber: null,
        driverId: effectiveDriverId, driverName: effectiveDriverName, paymentMode,
        chequeId: chequeRecord?._id,
        chequeNumber: chequeDetails?.chequeNumber,
        chequeDate: chequeDetails?.chequeDate,
        bankName: chequeDetails?.bankName,
        source: source || 'MANUAL_ADJUSTMENT',
        collectionId,
        runningBalance: 0, previousBalance: 0, transactionDate,
        description: `Advance/Unallocated payment of ₹${advanceAmount}`,
        createdBy
      }], { session });
      createdEntries.push(advanceEntry[0]);
      console.log(`✅ Recorded ₹${advanceAmount} as advance (unallocated surplus) for ${customerName}`);
    }

    // === ADVANCE APPLIED: offset entry when consuming existing advance balance ===
    // This keeps the running ledger balance stable while marking the invoice paid
    if (advanceApplied > 0.01) {
      const advanceOffsetEntry = await CreditLedger.create([{
        customerId, customerName, customerType,
        transactionType: 'ADVANCE_APPLIED',
        amount: +advanceApplied, // Positive — offsets the CREDIT_RECEIVED entries above
        invoiceNumber: null,
        driverId: effectiveDriverId, driverName: effectiveDriverName, paymentMode,
        source: source || 'MANUAL_ADJUSTMENT', collectionId,
        runningBalance: 0, previousBalance: 0,
        description: `Advance applied to invoice(s): ${safeAllocations.map(a => a.invoiceNumber).join(', ')}`,
        createdBy
      }], { session });
      createdEntries.push(advanceOffsetEntry[0]);
      console.log(`✅ Recorded ADVANCE_APPLIED offset of ₹${advanceApplied} for ${customerName}`);
    }

    // Save cheque with updated ledger entry IDs
    if (chequeRecord) {
      chequeRecord.creditLedgerEntries = createdEntries.map(e => e._id);
      await chequeRecord.save({ session });
    }

    // Recalculate running balances for all entries
    for (const entry of createdEntries) {
      const previousBalance = await CreditLedger.getCurrentBalance(customerId);
      entry.previousBalance = previousBalance;
      entry.runningBalance = previousBalance + entry.amount;
      await entry.save({ session });
    }

    // Update CounterSaleOrder records for each invoice allocation
    for (const allocation of safeAllocations) {
      console.log(`🔍 Processing allocation: ${allocation.invoiceNumber}, Amount: ${allocation.amount}`);
      
      if (allocation.invoiceNumber && allocation.invoiceNumber.startsWith('CS-')) {
        console.log(`🔍 Looking up CounterSaleOrder with orderNumber: ${allocation.invoiceNumber}`);
        
        const order = await CounterSaleOrder.findOne({ 
          orderNumber: allocation.invoiceNumber 
        }).session(session);
        
        if (order) {
          const paymentAmount = parseFloat(allocation.amount);
          // Use totalAmount (the actual field in the schema)
          const orderTotal = order.totalAmount || 0;
          // Calculate current paid amount from paymentDetails if paidAmount not set
          const currentPaid = order.paidAmount || 
            (order.paymentDetails || []).reduce((sum, p) => sum + (p.amount || 0), 0);
          const newPaidAmount = currentPaid + paymentAmount;
          
          console.log(`✅ Found CounterSaleOrder: ${order._id}, Current paidAmount: ${currentPaid}, totalAmount: ${orderTotal}`);
          
          // Determine payment status
          let newPaymentStatus = 'Credited';
          if (newPaidAmount >= orderTotal) {
            newPaymentStatus = 'Paid';
          } else if (newPaidAmount > 0) {
            newPaymentStatus = 'Partial';
          }
          
          // Add payment to paymentDetails array AND update paidAmount
          const paymentEntry = {
            paymentType: paymentMode === 'CASH' ? 'Cash' : (paymentMode === 'CHEQUE' ? 'Cheque' : 'Cash'),
            amount: paymentAmount,
            paidAt: new Date(),
            creditUpdated: true
          };
          
          // If cheque payment, add cheque details
          if (paymentMode === 'CHEQUE' && chequeDetails) {
            paymentEntry.chequeNumber = chequeDetails.chequeNumber;
            paymentEntry.chequeDate = chequeDetails.chequeDate;
            paymentEntry.bankName = chequeDetails.bankName;
          }
          
          // Use findOneAndUpdate with $set and $push to update both fields
          const updatedOrder = await CounterSaleOrder.findByIdAndUpdate(
            order._id, 
            {
              $set: {
                paidAmount: newPaidAmount,
                paymentStatus: newPaymentStatus,
                lastPaymentDate: new Date(),
                lastPaymentMode: paymentMode
              },
              $push: {
                paymentDetails: paymentEntry
              }
            }, 
            { session, new: true }
          );
          
          console.log(`📝 Updated CounterSaleOrder ${allocation.invoiceNumber}: Paid ₹${newPaidAmount}/${orderTotal}, Status: ${newPaymentStatus}`);
          console.log(`✅ Verified update - paidAmount now: ${updatedOrder?.paidAmount}, paymentStatus: ${updatedOrder?.paymentStatus}`);
        } else {
          console.log(`⚠️ CounterSaleOrder NOT FOUND for orderNumber: ${allocation.invoiceNumber}`);
        }
      } else {
        console.log(`ℹ️ Skipping non-CS invoice: ${allocation.invoiceNumber}`);
      }
    }

    // Update CreditManagement record
    const creditManagementRecord = await CreditManagement.findOne({ customerId }).session(session);
    if (creditManagementRecord) {
      // Only new cash increases totalPaymentReceived; advance application does NOT (already counted)
      const newTotalReceived = (creditManagementRecord.totalPaymentReceived || 0) + parseFloat(totalAmount || 0);
      // Outstanding = totalCreditGiven - totalPaymentReceived (can go negative = advance outstanding)
      const newOutstanding = (creditManagementRecord.totalCreditGiven || 0) - newTotalReceived;
      // advanceBalance tracks how much of the advance is still available
      const newAdvanceBalance = Math.max(0,
        (creditManagementRecord.advanceBalance || 0) + advanceAmount - advanceApplied
      );
      // Compute creditStatus (mirrors pre-save hook logic, needed because findByIdAndUpdate skips hooks)
      let newCreditStatus;
      if (newOutstanding < 0) newCreditStatus = 'Advance';
      else if (newOutstanding === 0) newCreditStatus = 'Cleared';
      else if ((creditManagementRecord.creditLimit || 0) > 0 && newOutstanding > creditManagementRecord.creditLimit) newCreditStatus = 'Blocked';
      else if ((creditManagementRecord.daysPastDue || 0) > (creditManagementRecord.paymentTermsDays || 30)) newCreditStatus = 'Overdue';
      else newCreditStatus = 'Active';

      await CreditManagement.findByIdAndUpdate(creditManagementRecord._id, {
        outstandingBalance: newOutstanding,
        totalPaymentReceived: newTotalReceived,
        advanceBalance: newAdvanceBalance,
        creditStatus: newCreditStatus,
        lastPaymentDate: new Date(),
        lastPaymentMode: paymentMode
      }, { session });

      console.log(`📝 Updated CreditManagement for ${customerName}: Outstanding ₹${newOutstanding}, Advance Balance ₹${newAdvanceBalance}, Status: ${newCreditStatus}`);
    }

    // ============ SYNC TO CASHCOLLECTION.creditAllocations (FOR DRIVER APP) ============
    // This is CRITICAL - driver app fetches credits from CashCollection.creditAllocations
    // When credit is received, we MUST update the receivedAmount in creditAllocations
    for (const allocation of safeAllocations) {
      // Find CashCollections with this customer's credit allocation matching the invoice
      const collections = await CashCollection.find({
        'creditAllocations.shopId': customerId,
        $or: [
          { 'creditAllocations.invoiceNumber': allocation.invoiceNumber },
          { 'creditAllocations.billReference.billNumber': allocation.invoiceNumber }
        ]
      }).session(session);

      for (const collection of collections) {
        let updated = false;
        for (const creditAlloc of collection.creditAllocations) {
          // Match by shopId AND (invoiceNumber OR billReference.billNumber)
          const shopIdMatch = creditAlloc.shopId?.toString() === customerId.toString();
          const invoiceMatch = creditAlloc.invoiceNumber === allocation.invoiceNumber ||
                               creditAlloc.billReference?.billNumber === allocation.invoiceNumber;
          
          if (shopIdMatch && invoiceMatch) {
            // Update receivedAmount
            creditAlloc.receivedAmount = (creditAlloc.receivedAmount || 0) + parseFloat(allocation.amount);
            updated = true;
            console.log(`📝 Synced CashCollection creditAllocation: ${creditAlloc.shopName} - Invoice ${allocation.invoiceNumber}, Received: ₹${creditAlloc.receivedAmount}`);
          }
        }
        
        if (updated) {
          await collection.save({ session });
        }
      }
    }
    // ============ END SYNC TO CASHCOLLECTION ============

    // Update customer's total credit balance
    const CustomerModel = customerType === 'Retailer' ? Retailer : Wholesaler;
    const finalBalance = await CreditLedger.getCurrentBalance(customerId);
    await CustomerModel.findByIdAndUpdate(customerId, {
      totalCreditBalance: finalBalance,
      lastCreditUpdate: new Date()
    }, { session });

    await session.commitTransaction();

    console.log(`✅ Payment: ₹${totalAmount} cash + ₹${advanceApplied} advance → ${safeAllocations.length} invoice(s)${advanceAmount > 0.01 ? ` + ₹${advanceAmount} unallocated (advance top-up)` : ''} for ${customerName}`);
    return {
      success: true,
      ledgerEntries: createdEntries,
      chequeRecord,
      newBalance: finalBalance
    };
  } catch (error) {
    await session.abortTransaction();
    console.error('[allocatePaymentToInvoices] Error:', error.message);
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Get all outstanding invoices for a customer with pending amounts
 * Enhanced version that returns invoice details with customer info
 */
export const getCustomerOutstandingInvoices = async (customerId, customerType) => {
  if (!customerId) {
    throw new Error('Customer ID is required');
  }

  // Resolve all linked IDs (CounterSaleCustomer ↔ Retailer/Wholesaler)
  const allCustomerIds = await resolveAllLinkedCustomerIds(customerId);
  const customerIdQuery = allCustomerIds.length > 1
    ? { $in: allCustomerIds }
    : (() => { try { return new mongoose.Types.ObjectId(customerId); } catch (e) { return customerId; } })();

  // QUERY 1: Get all CREDIT_GIVEN entries for this customer (invoice list)
  const creditGivenEntries = await CreditLedger.find({
    customerId: customerIdQuery,
    transactionType: 'CREDIT_GIVEN',
    invoiceNumber: { $exists: true, $ne: null, $ne: '' }
  }).sort({ createdAt: -1 }).lean();

  const invoiceNumbers = [...new Set(creditGivenEntries.map(e => e.invoiceNumber))];
  
  if (invoiceNumbers.length === 0) {
    // No invoices — just compute advance balance
    let advanceBalance = 0;
    try {
      const [unallocated, applied] = await Promise.all([
        CreditLedger.find({ customerId: customerIdQuery, transactionType: 'CREDIT_RECEIVED', $or: [{ invoiceNumber: null }, { invoiceNumber: { $exists: false } }, { invoiceNumber: '' }] }).lean(),
        CreditLedger.find({ customerId: customerIdQuery, transactionType: 'ADVANCE_APPLIED' }).lean()
      ]);
      advanceBalance = Math.max(0, unallocated.reduce((s, e) => s + Math.abs(e.amount), 0) - applied.reduce((s, e) => s + Math.abs(e.amount), 0));
    } catch (_) {}
    return { customerId, customerType, totalOutstanding: 0, invoiceCount: 0, invoices: [], advanceBalance };
  }

  // QUERY 2: Single aggregate computes balance for ALL invoices at once
  // Replaces the old sequential `for` loop that called getInvoiceBalance() per invoice
  const [balanceAgg, advanceData] = await Promise.all([
    CreditLedger.aggregate([
      { $match: { invoiceNumber: { $in: invoiceNumbers } } },
      {
        $group: {
          _id: '$invoiceNumber',
          totalGiven: { $sum: { $cond: [{ $eq: ['$transactionType', 'CREDIT_GIVEN'] }, { $abs: '$amount' }, 0] } },
          totalReceived: { $sum: { $cond: [{ $in: ['$transactionType', ['CREDIT_RECEIVED', 'BILL_CANCELLED']] }, { $abs: '$amount' }, 0] } },
          bounceReversals: { $sum: { $cond: [{ $eq: ['$transactionType', 'CHEQUE_BOUNCE'] }, { $abs: '$amount' }, 0] } },
          txCount: { $sum: 1 }
        }
      }
    ]),
    // QUERY 3 (parallel): advance balance computation
    Promise.all([
      CreditLedger.find({ customerId: customerIdQuery, transactionType: 'CREDIT_RECEIVED', $or: [{ invoiceNumber: null }, { invoiceNumber: { $exists: false } }, { invoiceNumber: '' }] }).lean(),
      CreditLedger.find({ customerId: customerIdQuery, transactionType: 'ADVANCE_APPLIED' }).lean()
    ])
  ]);

  // Build O(1) balance lookup map
  const balanceMap = new Map();
  for (const b of balanceAgg) {
    const paidAmount = Math.max(0, b.totalReceived - b.bounceReversals);
    balanceMap.set(b._id, {
      totalAmount: b.totalGiven,
      paidAmount,
      remainingBalance: Math.max(0, b.totalGiven - paidAmount),
      transactions: b.txCount
    });
  }

  // Build the outstanding invoices list — no additional DB calls
  const entryByInvoice = new Map();
  for (const e of creditGivenEntries) {
    if (!entryByInvoice.has(e.invoiceNumber)) entryByInvoice.set(e.invoiceNumber, e);
  }

  const outstandingInvoices = [];
  for (const invoiceNumber of invoiceNumbers) {
    const balance = balanceMap.get(invoiceNumber);
    if (!balance || balance.remainingBalance <= 0) continue;
    const originalEntry = entryByInvoice.get(invoiceNumber);
    outstandingInvoices.push({
      invoiceNumber,
      invoiceDate: originalEntry?.invoiceDate || originalEntry?.createdAt,
      totalAmount: balance.totalAmount,
      paidAmount: balance.paidAmount,
      pendingAmount: balance.remainingBalance,
      customerId,
      customerName: originalEntry?.customerName,
      customerType: originalEntry?.customerType || customerType,
      driverName: originalEntry?.driverName,
      transactions: balance.transactions,
      createdAt: originalEntry?.createdAt,
      updatedAt: originalEntry?.updatedAt
    });
  }

  // Sort oldest invoice first (FIFO — pay off the oldest dues first)
  outstandingInvoices.sort((a, b) => {
    const dateA = new Date(a.invoiceDate || 0);
    const dateB = new Date(b.invoiceDate || 0);
    return dateA - dateB;
  });

  // Compute advance balance (already fetched in parallel above)
  const [unallocatedEntries, advanceAppliedEntries] = advanceData;
  const totalUnallocated = unallocatedEntries.reduce((s, e) => s + Math.abs(e.amount), 0);
  const totalApplied = advanceAppliedEntries.reduce((s, e) => s + Math.abs(e.amount), 0);
  const advanceBalance = Math.max(0, totalUnallocated - totalApplied);
  console.log(`[getCustomerOutstandingInvoices] Done — ${outstandingInvoices.length}/${invoiceNumbers.length} invoices outstanding, advanceBalance ₹${advanceBalance} (3 DB queries)`);

  return {
    customerId,
    customerType,
    totalOutstanding: outstandingInvoices.reduce((sum, inv) => sum + inv.pendingAmount, 0),
    invoiceCount: outstandingInvoices.length,
    invoices: outstandingInvoices,
    advanceBalance
  };
};

/**
 * Get Day-wise Invoice Report for Credit Management
 * Returns all invoice entries grouped by date with filters
 * OPTIMIZED: uses 2 DB queries total instead of N+1 sequential queries
 */
export const getDayWiseInvoiceReport = async (filters = {}) => {
  try {
    const {
      startDate,
      endDate,
      partyType,
      search,
      salesmanId,
      driverId,
      managerSearch,
      bankPaymentStartDate,
      bankPaymentEndDate,
      paymentMode,
      excludePaidInvoices = false,
      includePartySummary = false
    } = filters;

    // Use explicit IST (+05:30) timezone offset so date boundaries are always
    // computed in Indian Standard Time, regardless of the server's local timezone.
    const getLocalStartOfDay = (dateString) => {
      if (!dateString) return null;
      return new Date(`${dateString}T00:00:00.000+05:30`);
    };

    const getLocalEndOfDay = (dateString) => {
      if (!dateString) return null;
      return new Date(`${dateString}T23:59:59.999+05:30`);
    };
    
    // Build base query for CREDIT_GIVEN (invoice creation) entries
    // NOTE: Use $nin instead of duplicate $ne keys (JS objects override duplicate keys)
    const query = {
      transactionType: 'CREDIT_GIVEN',
      invoiceNumber: { $exists: true, $nin: [null, ''] }
    };
    
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = getLocalStartOfDay(startDate);
      if (endDate) {
        query.createdAt.$lte = getLocalEndOfDay(endDate);
      }
    }
    if (partyType) query.customerType = partyType;
    if (search) {
      query.$or = [
        { customerName: { $regex: search, $options: 'i' } },
        { invoiceNumber: { $regex: search, $options: 'i' } }
      ];
    }
    // For driverId: find all invoiceNumbers linked to this driver (from ANY entry type)
    // This ensures counter sale invoices are included even if the CREDIT_GIVEN entry lacks driverId
    if (driverId) {
      const driverInvoiceNumbers = await CreditLedger.distinct('invoiceNumber', {
        driverId: new mongoose.Types.ObjectId(driverId),
        invoiceNumber: { $exists: true, $nin: [null, ''] }
      });
      if (driverInvoiceNumbers.length === 0) {
        return { success: true, data: { invoices: [], summary: { totalInvoiceAmount: 0, totalCreditReceived: 0, totalBalance: 0, totalInvoices: 0, totalDays: 0 } } };
      }
      query.invoiceNumber = { $in: driverInvoiceNumbers };
    }

    // Optional payment mode filter: include invoices that have at least one CREDIT_RECEIVED entry in the selected mode
    if (paymentMode) {
      const paymentModeValues = String(paymentMode)
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);

      if (paymentModeValues.length > 0) {
        const paymentModeInvoiceNumbers = await CreditLedger.distinct('invoiceNumber', {
          invoiceNumber: { $exists: true, $nin: [null, ''] },
          transactionType: 'CREDIT_RECEIVED',
          paymentMode: { $in: paymentModeValues }
        });

        if (paymentModeInvoiceNumbers.length === 0) {
          return { success: true, data: { invoices: [], summary: { totalInvoiceAmount: 0, totalCreditReceived: 0, totalBalance: 0, totalInvoices: 0, totalDays: 0 } } };
        }

        // Intersect via a Set. `Array.includes` inside `filter` rescans the whole
        // list per element, which is O(n*m) — with ~10k invoices on both sides
        // that was ~100M string comparisons blocking the event loop.
        const paymentModeInvoiceSet = new Set(paymentModeInvoiceNumbers);
        const existingInvoiceFilter = query.invoiceNumber && query.invoiceNumber.$in;

        if (existingInvoiceFilter) {
          const intersection = existingInvoiceFilter.filter((invoiceNumber) => paymentModeInvoiceSet.has(invoiceNumber));
          if (intersection.length === 0) {
            return { success: true, data: { invoices: [], summary: { totalInvoiceAmount: 0, totalCreditReceived: 0, totalBalance: 0, totalInvoices: 0, totalDays: 0 } } };
          }
          query.invoiceNumber = { $in: intersection };
        } else {
          query.invoiceNumber = { $in: paymentModeInvoiceNumbers };
        }
      }
    }
    
    console.log('[getDayWiseInvoiceReport] Query:', JSON.stringify(query));

    // QUERY 1: Fetch all CREDIT_GIVEN entries matching the filter
    const allEntries = await CreditLedger.find(query)
      .select([
        'invoiceNumber', 'customerName', 'customerType', 'customerId',
        'amount', 'description', 'driverName', 'driverId', 'managerName',
        'source', 'createdAt', 'updatedAt'
      ].join(' '))
      .sort({ createdAt: -1 })
      .populate('driverId', 'name')
      .lean();
    
    console.log(`[getDayWiseInvoiceReport] Found ${allEntries.length} credit_given entries`);

    if (allEntries.length === 0) {
      return { success: true, data: { invoices: [], summary: { totalInvoiceAmount: 0, totalCreditReceived: 0, totalBalance: 0, totalInvoices: 0, totalDays: 0 } } };
    }

    // Collect all unique invoice numbers
    const allInvoiceNumbers = [...new Set(allEntries.map(e => e.invoiceNumber).filter(Boolean))];
    
    // QUERY 2: Single aggregate to compute ALL invoice balances + last payment dates at once
    // This replaces N*2 sequential queries with 1 aggregate
    const balanceAgg = await CreditLedger.aggregate([
      { $match: { invoiceNumber: { $in: allInvoiceNumbers } } },
      {
        $group: {
          _id: '$invoiceNumber',
          totalGiven: {
            $sum: { $cond: [{ $eq: ['$transactionType', 'CREDIT_GIVEN'] }, { $abs: '$amount' }, 0] }
          },
          totalReceived: {
            $sum: { $cond: [{ $in: ['$transactionType', ['CREDIT_RECEIVED', 'BILL_CANCELLED']] }, { $abs: '$amount' }, 0] }
          },
          bounceReversals: {
            $sum: { $cond: [{ $eq: ['$transactionType', 'CHEQUE_BOUNCE'] }, { $abs: '$amount' }, 0] }
          },
          lastPaymentDate: {
            $max: { $cond: [{ $eq: ['$transactionType', 'CREDIT_RECEIVED'] }, '$createdAt', null] }
          }
        }
      }
    ]);
    
    // QUERY 3: For ICICI/UNION payments, get the latest CREDIT_RECEIVED per invoice
    // to check if the most recent payment is a bank payment (need to show transactionDate instead of createdAt)
    const bankPaymentAgg = await CreditLedger.aggregate([
      {
        $match: {
          invoiceNumber: { $in: allInvoiceNumbers },
          transactionType: 'CREDIT_RECEIVED'
        }
      },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$invoiceNumber',
          latestPaymentMode: { $first: '$paymentMode' },
          latestTransactionDate: { $first: '$transactionDate' },
          latestCreatedAt: { $first: '$createdAt' }
        }
      },
      {
        $match: {
          latestPaymentMode: { $in: ['ICICI', 'UNION', 'OTHER'] },
          latestTransactionDate: { $ne: null }
        }
      }
    ]);

    // Build lookup: invoiceNumber → bank transactionDate (only for ICICI/UNION latest payments)
    const bankDateMap = new Map();
    for (const bp of bankPaymentAgg) {
      bankDateMap.set(bp._id, bp.latestTransactionDate);
    }

    // Build O(1) lookup map from the aggregate results
    const balanceMap = new Map();
    for (const b of balanceAgg) {
      const paidAmount = b.totalReceived - b.bounceReversals;
      // If the latest CREDIT_RECEIVED is ICICI/UNION, use bank transactionDate instead of createdAt
      const effectiveLastPaymentDate = bankDateMap.get(b._id) || b.lastPaymentDate;
      balanceMap.set(b._id, {
        totalAmount: b.totalGiven,
        paidAmount: Math.max(0, paidAmount),
        // Keep signed balance so overpayments appear as negative values.
        remainingBalance: b.totalGiven - paidAmount,
        lastPaymentDate: effectiveLastPaymentDate
      });
    }
    
    // Build invoice map in memory
    const invoiceMap = new Map();
    for (const entry of allEntries) {
      const invoiceNumber = entry.invoiceNumber;
      if (invoiceMap.has(invoiceNumber)) continue;
      
      const balance = balanceMap.get(invoiceNumber);
      invoiceMap.set(invoiceNumber, {
        date: new Date(entry.createdAt).toISOString().split('T')[0],
        invoiceNumber,
        customerName: entry.customerName,
        customerType: entry.customerType,
        customerId: entry.customerId,
        invoiceAmount: balance?.totalAmount ?? Math.abs(entry.amount || 0),
        creditReceivedAmount: balance?.paidAmount ?? 0,
        creditReceivedDate: balance?.lastPaymentDate ?? null,
        balanceAmount: balance?.remainingBalance ?? ((balance?.totalAmount ?? Math.abs(entry.amount || 0)) - (balance?.paidAmount ?? 0)),
        remarks: entry.description || '',
        salesmanName: entry.driverName || entry.driverId?.name || '-',
        managerName: entry.managerName || '-',
        driverId: entry.driverId,
        source: entry.source || '',
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt
      });
    }
    
    // ============================
    // ENRICH: For Counter Sale invoices without a salesman, look up the
    // assigned driver from the CounterSaleOrder (by orderNumber = invoiceNumber).
    // Single batch query — no N+1 problem.
    // ============================
    const counterSaleInvoiceNumbers = [];
    for (const [invNum, inv] of invoiceMap) {
      if ((inv.source === 'COUNTER_SALE' || inv.source === 'COUNTER_SALE_BIFURCATION') && inv.salesmanName === '-') {
        counterSaleInvoiceNumbers.push(invNum);
      }
    }
    if (counterSaleInvoiceNumbers.length > 0) {
      try {
        const counterOrders = await CounterSaleOrder.find(
          { orderNumber: { $in: counterSaleInvoiceNumbers } },
          { orderNumber: 1, assignedDriverName: 1, assignedDriver: 1 }
        ).populate('assignedDriver', 'name').lean();
        
        const orderDriverMap = new Map();
        for (const order of counterOrders) {
          const driverName = order.assignedDriverName || order.assignedDriver?.name || '';
          if (driverName) orderDriverMap.set(order.orderNumber, driverName);
        }
        
        for (const invNum of counterSaleInvoiceNumbers) {
          const driverName = orderDriverMap.get(invNum);
          if (driverName) {
            invoiceMap.get(invNum).salesmanName = driverName;
          }
        }
        console.log(`[getDayWiseInvoiceReport] Enriched ${orderDriverMap.size}/${counterSaleInvoiceNumbers.length} counter sale invoices with driver names`);
      } catch (csErr) {
        console.warn('[getDayWiseInvoiceReport] Failed to enrich counter sale driver names:', csErr.message);
      }
    }
    
    // Convert to array
    let invoices = Array.from(invoiceMap.values());
    
    // Optional manager-name filter (in-memory, no DB needed)
    if (managerSearch) {
      const managerList = (Array.isArray(managerSearch) ? managerSearch : String(managerSearch).split(','))
        .map(m => m.trim().toLowerCase())
        .filter(Boolean);

      if (managerList.length > 0) {
        invoices = invoices.filter(inv => {
          if (!inv.managerName) return false;
          const invMgr = inv.managerName.toLowerCase();
          return managerList.some(m => invMgr === m || invMgr.includes(m));
        });
      }
    }

    // Optional bank payment date filter (matches any CREDIT_RECEIVED with transactionDate in range)
    if (bankPaymentStartDate || bankPaymentEndDate) {
      const bankStart = bankPaymentStartDate ? getLocalStartOfDay(bankPaymentStartDate) : null;
      const bankEnd = bankPaymentEndDate ? getLocalEndOfDay(bankPaymentEndDate) : null;

      const bankDateMatch = {
        invoiceNumber: { $in: allInvoiceNumbers },
        transactionType: 'CREDIT_RECEIVED',
        transactionDate: { $ne: null }
      };
      if (bankStart) bankDateMatch.transactionDate.$gte = bankStart;
      if (bankEnd) bankDateMatch.transactionDate.$lte = bankEnd;

      const bankDateInvoiceNumbers = await CreditLedger.distinct('invoiceNumber', bankDateMatch);
      const bankDateSet = new Set(bankDateInvoiceNumbers.map(String));
      invoices = invoices.filter(inv => bankDateSet.has(String(inv.invoiceNumber)));
    }
    
    // The day-wise grouping is derived purely from `invoices`, so it is built on
    // the client instead of being sent. Serialising it here duplicated every
    // invoice in the payload and doubled both the response size and the memory
    // needed to stringify it. Only the day count is still needed server-side.
    const distinctDays = new Set(invoices.map(inv => inv.date));

    // The driver mobile report does not need individual paid invoice rows. Keep
    // Party-wise totals from the complete filtered set, then strip settled rows
    // from the invoice payload before it is serialised and sent over the network.
    const partySummary = includePartySummary
      ? Array.from(invoices.reduce((groups, invoice) => {
          const customerName = invoice.customerName || 'Unknown';
          const party = groups.get(customerName) || {
            customerName,
            customerType: invoice.customerType || '',
            totalInvoiceAmount: 0,
            totalReceived: 0,
            totalBalance: 0,
            invoiceCount: 0
          };
          party.totalInvoiceAmount += invoice.invoiceAmount || 0;
          party.totalReceived += invoice.creditReceivedAmount || 0;
          party.totalBalance += invoice.balanceAmount || 0;
          party.invoiceCount += 1;
          groups.set(customerName, party);
          return groups;
        }, new Map()).values())
      : undefined;

    if (excludePaidInvoices) {
      invoices = invoices.filter(invoice => (invoice.balanceAmount || 0) > 0);
    }

    const summary = {
      totalInvoiceAmount: invoices.reduce((s, inv) => s + inv.invoiceAmount, 0),
      totalCreditReceived: invoices.reduce((s, inv) => s + inv.creditReceivedAmount, 0),
      totalBalance: invoices.reduce((s, inv) => s + inv.balanceAmount, 0),
      totalInvoices: invoices.length,
      totalDays: distinctDays.size
    };

    console.log(`[getDayWiseInvoiceReport] Done — ${invoices.length} invoices, ${distinctDays.size} days (3 DB queries, ${bankDateMap.size} ICICI/UNION bank dates applied)`);

    return {
      success: true,
      data: {
        invoices,
        summary,
        ...(partySummary ? { partySummary } : {})
      }
    };
  } catch (error) {
    console.error('[getDayWiseInvoiceReport] Error:', error);
    throw error;
  }
};

export default {
  createLedgerEntry,
  getCustomerLedger,
  getInvoiceDetails,
  getDriverWiseCreditSummary,
  handleChequeBounce,
  getCreditSummary,
  getOutstandingInvoices,
  getPaidInvoices,
  allocatePaymentToInvoices,
  getCustomerOutstandingInvoices,
  getDayWiseInvoiceReport
};
