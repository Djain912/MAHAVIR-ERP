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
      description,
      createdBy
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
    runningBalance,
    previousBalance,
    description,
    createdBy,
    createdAt: new Date()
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
    // Check if this is a CounterSaleCustomer → get originalCustomerId
    const csCustomer = await CounterSaleCustomer.findById(objectIdCustomerId).lean();
    if (csCustomer && csCustomer.originalCustomerId) {
      const origId = csCustomer.originalCustomerId.toString();
      if (!addedIdSet.has(origId)) {
        allIds.push(new mongoose.Types.ObjectId(origId));
        addedIdSet.add(origId);
      }
    }
    
    // Check if this is a Retailer → get linked CounterSaleCustomer
    const retailer = await Retailer.findById(objectIdCustomerId).lean();
    if (retailer) {
      if (retailer.counterSaleCustomerId && !addedIdSet.has(retailer.counterSaleCustomerId.toString())) {
        allIds.push(new mongoose.Types.ObjectId(retailer.counterSaleCustomerId));
        addedIdSet.add(retailer.counterSaleCustomerId.toString());
      } else if (!retailer.counterSaleCustomerId && retailer.phone) {
        const csbyPhone = await CounterSaleCustomer.findOne({ phone: retailer.phone }).lean();
        if (csbyPhone && !addedIdSet.has(csbyPhone._id.toString())) {
          allIds.push(csbyPhone._id);
          addedIdSet.add(csbyPhone._id.toString());
        }
      }
    }
    
    // Check if this is a Wholesaler → get linked CounterSaleCustomer
    const wholesaler = await Wholesaler.findById(objectIdCustomerId).lean();
    if (wholesaler) {
      if (wholesaler.counterSaleCustomerId && !addedIdSet.has(wholesaler.counterSaleCustomerId.toString())) {
        allIds.push(new mongoose.Types.ObjectId(wholesaler.counterSaleCustomerId));
        addedIdSet.add(wholesaler.counterSaleCustomerId.toString());
      } else if (!wholesaler.counterSaleCustomerId && wholesaler.phone) {
        const csbyPhone = await CounterSaleCustomer.findOne({ phone: wholesaler.phone }).lean();
        if (csbyPhone && !addedIdSet.has(csbyPhone._id.toString())) {
          allIds.push(csbyPhone._id);
          addedIdSet.add(csbyPhone._id.toString());
        }
      }
    }
    
    // If this is a CounterSaleCustomer but originalCustomerId wasn't set, find by phone
    if (csCustomer && !csCustomer.originalCustomerId && csCustomer.phone) {
      const retByPhone = await Retailer.findOne({ phone: csCustomer.phone }).lean();
      if (retByPhone && !addedIdSet.has(retByPhone._id.toString())) {
        allIds.push(retByPhone._id);
        addedIdSet.add(retByPhone._id.toString());
      }
      const whlByPhone = await Wholesaler.findOne({ phone: csCustomer.phone }).lean();
      if (whlByPhone && !addedIdSet.has(whlByPhone._id.toString())) {
        allIds.push(whlByPhone._id);
        addedIdSet.add(whlByPhone._id.toString());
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

  const ledger = await CreditLedger.find(query)
    .sort({ createdAt: -1 })
    .populate('driverId', 'name phone')
    .populate('chequeId', 'chequeNumber bankName status')
    .populate('createdBy', 'name')
    .lean();

  console.log(`[getCustomerLedger] CreditLedger entries found: ${ledger.length}`);

  // Also fetch embedded transactions from CreditManagement model
  // This covers credit given through dispatch/collection flow which only writes to CreditManagement
  let cmTransactions = [];
  try {
    // Search by all linked customer IDs to capture CreditManagement records
    const cmQuery = allCustomerIds.length > 1
      ? { partyId: { $in: allCustomerIds } }
      : (objectIdCustomerId ? { partyId: objectIdCustomerId } : { partyId: customerId });
    const creditMgmtRecord = await CreditManagement.findOne(cmQuery)
      .populate('transactions.createdBy', 'name')
      .lean();
    
    console.log(`[getCustomerLedger] CreditManagement record found: ${!!creditMgmtRecord}, transactions: ${creditMgmtRecord?.transactions?.length || 0}`);

    if (creditMgmtRecord && creditMgmtRecord.transactions && creditMgmtRecord.transactions.length > 0) {
      // Map CreditManagement transactions to CreditLedger format
      const transactionTypeMap = {
        'Credit Given': 'CREDIT_GIVEN',
        'Payment Received': 'CREDIT_RECEIVED',
        'Credit Adjustment': 'CREDIT_ADJUSTMENT',
        'Discount Given': 'DISCOUNT_GIVEN',
        'bill_cancelled': 'BILL_CANCELLED',
        'Bill Cancelled': 'BILL_CANCELLED'
      };

      // Collect existing ledger entry identifiers to avoid duplicates
      const existingKeys = new Set(
        ledger.map(e => `${e.transactionType}_${Math.abs(e.amount)}_${new Date(e.createdAt).toISOString().slice(0,10)}`)
      );

      let runningBal = 0;
      // Sort CM transactions chronologically to calculate running balance
      const sortedCmTx = [...creditMgmtRecord.transactions].sort((a, b) => new Date(a.date) - new Date(b.date));
      
      for (const tx of sortedCmTx) {
        const mappedType = transactionTypeMap[tx.transactionType] || tx.transactionType;
        const amount = tx.transactionType === 'Payment Received' || tx.transactionType === 'bill_cancelled' || tx.transactionType === 'Bill Cancelled'
          ? -Math.abs(tx.amount)
          : Math.abs(tx.amount);
        
        runningBal += amount;

        // Check if this transaction already exists in ledger (deduplicate)
        const txKey = `${mappedType}_${Math.abs(tx.amount)}_${new Date(tx.date).toISOString().slice(0,10)}`;
        if (existingKeys.has(txKey)) continue;

        cmTransactions.push({
          _id: tx._id,
          customerId: customerId,
          customerName: creditMgmtRecord.partyName,
          customerType: creditMgmtRecord.partyType,
          transactionType: mappedType,
          amount: amount,
          invoiceNumber: tx.billReference?.billNumber || null,
          invoiceDate: tx.date,
          paymentMode: tx.paymentMethod || null,
          chequeId: tx.chequeId || null,
          source: 'CreditManagement',
          collectionId: tx.collectionId || null,
          runningBalance: runningBal,
          previousBalance: runningBal - amount,
          description: tx.remarks || (tx.billReference?.billNumber ? `Bill: ${tx.billReference.billNumber}` : null),
          createdBy: tx.createdBy || null,
          createdAt: tx.date,
          updatedAt: tx.date,
          _fromCreditManagement: true
        });
      }
    }
  } catch (cmError) {
    console.error('[getCustomerLedger] Error fetching CreditManagement transactions:', cmError.message);
    // Don't throw - CreditLedger entries are still valid
  }

  // Merge ledger entries from both sources
  const combinedLedger = [...ledger, ...cmTransactions].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  // Get current balance
  const currentBalance = await CreditLedger.getCurrentBalance(customerId);
  
  // If no CreditLedger balance but we have CreditManagement data, use CM balance
  let finalBalance = currentBalance;
  if (finalBalance === 0 && cmTransactions.length > 0) {
    try {
      const cmRecord = await CreditManagement.findOne({ partyId: customerId }).lean();
      if (cmRecord) {
        finalBalance = cmRecord.outstandingBalance || (cmRecord.totalCreditGiven - cmRecord.totalPaymentReceived);
      }
    } catch (e) { /* ignore */ }
  }

  // Calculate totals from combined ledger entries
  const totalCreditGiven = combinedLedger
    .filter(entry => entry.transactionType === 'CREDIT_GIVEN')
    .reduce((sum, entry) => sum + Math.abs(entry.amount), 0);

  const totalCreditReceived = combinedLedger
    .filter(entry => entry.transactionType === 'CREDIT_RECEIVED' || entry.transactionType === 'BILL_CANCELLED')
    .reduce((sum, entry) => sum + Math.abs(entry.amount), 0);

  return {
    ledger: combinedLedger,
    currentBalance: finalBalance,
    totalEntries: combinedLedger.length,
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
    .populate('customerId')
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
    // Resolve all linked IDs (Counter Sale ↔ Retailer/Wholesaler)
    const allIds = await resolveAllLinkedCustomerIds(filters.customerId);
    if (allIds.length > 1) {
      query.customerId = { $in: allIds };
    } else {
      try {
        query.customerId = new mongoose.Types.ObjectId(filters.customerId);
      } catch (e) {
        query.customerId = filters.customerId;
      }
    }
  }

  if (filters.customerType && !query.customerId?.$in) {
    // Only filter by type if we're not already querying across linked IDs
    query.customerType = filters.customerType;
  }

  // Get all unique invoice numbers
  const invoices = await CreditLedger.aggregate([
    { $match: query },
    { $match: { invoiceNumber: { $exists: true, $ne: null } } },
    { $group: { _id: '$invoiceNumber' } },
    { $project: { invoiceNumber: '$_id', _id: 0 } }
  ]);

  // Get balance for each invoice
  const invoiceDetails = await Promise.all(
    invoices.map(inv => CreditLedger.getInvoiceBalance(inv.invoiceNumber))
  );

  // Filter only outstanding invoices
  return invoiceDetails.filter(inv => inv && inv.remainingBalance > 0);
};

/**
 * Get fully paid invoices (for history/reference)
 */
export const getPaidInvoices = async (filters = {}) => {
  const query = {};

  if (filters.customerId) {
    // Resolve all linked IDs (Counter Sale ↔ Retailer/Wholesaler)
    const allIds = await resolveAllLinkedCustomerIds(filters.customerId);
    if (allIds.length > 1) {
      query.customerId = { $in: allIds };
    } else {
      try {
        query.customerId = new mongoose.Types.ObjectId(filters.customerId);
      } catch (e) {
        query.customerId = filters.customerId;
      }
    }
  }

  if (filters.customerType && !query.customerId?.$in) {
    query.customerType = filters.customerType;
  }

  // Get all unique invoice numbers
  const invoices = await CreditLedger.aggregate([
    { $match: query },
    { $match: { invoiceNumber: { $exists: true, $ne: null } } },
    { $group: { _id: '$invoiceNumber' } },
    { $project: { invoiceNumber: '$_id', _id: 0 } }
  ]);

  // Get balance for each invoice
  const invoiceDetails = await Promise.all(
    invoices.map(inv => CreditLedger.getInvoiceBalance(inv.invoiceNumber))
  );

  // Filter only fully paid invoices (balance = 0)
  return invoiceDetails.filter(inv => inv && inv.remainingBalance === 0);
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
    if (!paymentMode || !['CASH', 'CHEQUE', 'ONLINE', 'ICICI', 'UNION'].includes(paymentMode)) {
      throw new Error('Valid payment mode (CASH, CHEQUE, ICICI, UNION) is required');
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
        driverId,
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
        // Get today's date for collection
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        // Find ANY cash collection for today (not just counter sale)
        let cashCollection = await CashCollection.findOne({
          collectionDate: { $gte: today, $lt: tomorrow }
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
          // New simplified format: note500, note200, note100, note50, note20, note10, totalCoins
          const denomMap = {
            'note500': 500, 'note200': 200, 'note100': 100,
            'note50': 50, 'note20': 20, 'note10': 10
          };

          for (const [key, count] of Object.entries(denominations)) {
            if (key === 'totalCoins' && count > 0) {
              // totalCoins is already an amount, not a count
              coinsTotal = count;
              denominationTotal += count;
            } else if (count > 0 && denomMap[key]) {
              const value = denomMap[key];
              denominationTotal += value * count;
              denominationArray.push({
                noteValue: value,
                noteCount: count,
                totalValue: value * count
              });
            }
          }
          console.log(`📝 Credit Payment - Denominations processed: Notes ₹${denominationTotal - coinsTotal}, Coins ₹${coinsTotal}, Total ₹${denominationTotal}`);
          console.log(`📝 Denomination Array:`, JSON.stringify(denominationArray));
        }

        // Create new collection if none exists
        if (!cashCollection && driver) {
          console.log(`📝 Creating new CashCollection for credit payment`);
          cashCollection = new CashCollection({
            driverId: driver._id,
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
            // Add credit payment entry
            creditPayments: [{
              invoiceNumber: safeAllocations.map(a => a.invoiceNumber).filter(Boolean).join(', ') || 'Advance Payment',
              customerName,
              customerType,
              amount: totalAmount,
              denominations: denominationArray,
              coins: coinsTotal,
              paymentDate: new Date(),
              description: description || 'Credit Payment Received'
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
          cashCollection.creditPayments.push({
            invoiceNumber: safeAllocations.map(a => a.invoiceNumber).filter(Boolean).join(', ') || 'Advance Payment',
            customerName,
            customerType,
            amount: totalAmount,
            denominations: denominationArray,
            coins: coinsTotal,
            paymentDate: new Date(),
            description: description || 'Credit Payment Received'
          });
          
          cashCollection.markModified('denominations');
          cashCollection.markModified('grandTotals');
          cashCollection.markModified('creditPayments');
          await cashCollection.save({ session });
          
          console.log(`✅ Updated CashCollection ${cashCollection._id}:`);
          console.log(`   - Added ${denominationArray.length} denominations, coins: ₹${coinsTotal}`);
          console.log(`   - New totalCashCollected: ₹${cashCollection.totalCashCollected}`);
          console.log(`   - Updated denominations:`, JSON.stringify(cashCollection.denominations));
        }
      } catch (cashError) {
        console.error('⚠️ Failed to record cash to CashCollection:', cashError);
        console.error('⚠️ Error details:', cashError.message);
        // Don't fail the transaction for this non-critical operation
      }
    }

    // Create ledger entries for each invoice allocation
    for (const allocation of safeAllocations) {
      // Determine the transaction date - use parsedPaymentDate for ICICI/UNION, otherwise null (will use createdAt)
      const transactionDate = (paymentMode === 'ICICI' || paymentMode === 'UNION') && parsedPaymentDate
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
        driverId,
        driverName,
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
      const transactionDate = (paymentMode === 'ICICI' || paymentMode === 'UNION') && parsedPaymentDate
        ? parsedPaymentDate : null;
      const advanceEntry = await CreditLedger.create([{
        customerId, customerName, customerType,
        transactionType: 'CREDIT_RECEIVED',
        amount: -advanceAmount,
        invoiceNumber: null,
        driverId, driverName, paymentMode,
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
        driverId, driverName, paymentMode,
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

  // Get all CREDIT_GIVEN entries for this customer (invoices)
  const creditGivenEntries = await CreditLedger.find({
    customerId,
    transactionType: 'CREDIT_GIVEN',
    invoiceNumber: { $exists: true, $ne: null, $ne: '' }
  }).sort({ createdAt: -1 }).lean();

  // Get invoice-wise balances
  const invoiceNumbers = [...new Set(creditGivenEntries.map(e => e.invoiceNumber))];
  
  const outstandingInvoices = [];
  
  for (const invoiceNumber of invoiceNumbers) {
    const balance = await CreditLedger.getInvoiceBalance(invoiceNumber);
    if (balance && balance.remainingBalance > 0) {
      // Get the original credit entry for invoice details
      const originalEntry = creditGivenEntries.find(e => e.invoiceNumber === invoiceNumber);
      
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
        transactions: balance.transactions?.length || 0
      });
    }
  }

  // Sort by pending amount (highest first)
  outstandingInvoices.sort((a, b) => b.pendingAmount - a.pendingAmount);

  // --- Compute live advance balance from CreditLedger ---
  // Advance balance = sum of unallocated CREDIT_RECEIVED (no invoiceNumber) minus ADVANCE_APPLIED
  // This is reliable even if CreditManagement.advanceBalance field is stale or missing
  let advanceBalance = 0;
  try {
    const allCustomerIds = await resolveAllLinkedCustomerIds(customerId);
    const customerIdQuery = allCustomerIds.length > 1
      ? { $in: allCustomerIds }
      : (() => { try { return new mongoose.Types.ObjectId(customerId); } catch (e) { return customerId; } })();

    const [unallocatedEntries, advanceAppliedEntries] = await Promise.all([
      CreditLedger.find({
        customerId: customerIdQuery,
        transactionType: 'CREDIT_RECEIVED',
        $or: [
          { invoiceNumber: null },
          { invoiceNumber: { $exists: false } },
          { invoiceNumber: '' }
        ]
      }).lean(),
      CreditLedger.find({
        customerId: customerIdQuery,
        transactionType: 'ADVANCE_APPLIED'
      }).lean()
    ]);

    const totalUnallocated = unallocatedEntries.reduce((sum, e) => sum + Math.abs(e.amount), 0);
    const totalApplied = advanceAppliedEntries.reduce((sum, e) => sum + Math.abs(e.amount), 0);
    advanceBalance = Math.max(0, totalUnallocated - totalApplied);
    console.log(`[getCustomerOutstandingInvoices] advanceBalance computed: ₹${advanceBalance} (unallocated: ₹${totalUnallocated}, applied: ₹${totalApplied})`);
  } catch (advErr) {
    console.warn('[getCustomerOutstandingInvoices] Could not compute advance balance:', advErr.message);
  }

  return {
    customerId,
    customerType,
    totalOutstanding: outstandingInvoices.reduce((sum, inv) => sum + inv.pendingAmount, 0),
    invoiceCount: outstandingInvoices.length,
    invoices: outstandingInvoices,
    advanceBalance  // Live-computed from ledger entries — always accurate
  };
};

/**
 * Get Day-wise Invoice Report for Credit Management
 * Returns all invoice entries grouped by date with filters
 */
export const getDayWiseInvoiceReport = async (filters = {}) => {
  try {
    const { startDate, endDate, partyType, search, salesmanId, driverId, managerSearch } = filters;
    
    // Build query
    const query = {
      invoiceNumber: { $exists: true, $ne: null, $ne: '' }
    };
    
    // Date filter
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) {
        query.createdAt.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }
    
    // Party type filter
    if (partyType) {
      query.customerType = partyType;
    }
    
    // Search filter (customer name or invoice number)
    if (search) {
      query.$or = [
        { customerName: { $regex: search, $options: 'i' } },
        { invoiceNumber: { $regex: search, $options: 'i' } }
      ];
    }
    
    // Driver filter
    if (driverId) {
      query.driverId = new mongoose.Types.ObjectId(driverId);
    }
    
    console.log('[getDayWiseInvoiceReport] Query:', JSON.stringify(query));
    
    // Get all invoice entries (both CREDIT_GIVEN entries)
    const allEntries = await CreditLedger.find({
      ...query,
      transactionType: 'CREDIT_GIVEN'
    })
    .sort({ createdAt: -1 })
    .populate('driverId', 'name')
    .lean();
    
    console.log(`[getDayWiseInvoiceReport] Found ${allEntries.length} credit entries`);
    
    // Build invoice report with payment info
    const invoiceMap = new Map();
    
    for (const entry of allEntries) {
      const invoiceNumber = entry.invoiceNumber;
      
      if (!invoiceMap.has(invoiceNumber)) {
        // Get invoice balance
        const balance = await CreditLedger.getInvoiceBalance(invoiceNumber);
        
        // Get credit received entries for this invoice
        const creditReceived = await CreditLedger.find({
          invoiceNumber,
          transactionType: 'CREDIT_RECEIVED'
        })
        .sort({ createdAt: -1 })
        .limit(1)
        .lean();
        
        const lastPaymentEntry = creditReceived[0];
        
        invoiceMap.set(invoiceNumber, {
          date: new Date(entry.createdAt).toISOString().split('T')[0],
          invoiceNumber: entry.invoiceNumber,
          customerName: entry.customerName,
          customerType: entry.customerType,
          customerId: entry.customerId,
          invoiceAmount: Math.abs(balance?.totalAmount || entry.amount || 0),
          creditReceivedAmount: Math.abs(balance?.paidAmount || 0),
          creditReceivedDate: lastPaymentEntry?.createdAt || null,
          balanceAmount: balance?.remainingBalance || Math.abs(entry.amount || 0),
          remarks: entry.description || '',
          salesmanName: entry.driverName || entry.driverId?.name || '-',
          managerName: entry.managerName || '-', // MGR Name
          driverId: entry.driverId,
          createdAt: entry.createdAt
        });
      }
    }
    
    // Convert to array
    let invoices = Array.from(invoiceMap.values());
    
    // Filter by manager name if provided
    if (managerSearch) {
      const managerSearchLower = managerSearch.toLowerCase();
      invoices = invoices.filter(inv => 
        inv.managerName && inv.managerName.toLowerCase().includes(managerSearchLower)
      );
    }
    
    // Group by date for day-wise view
    const dayWiseData = {};
    invoices.forEach(inv => {
      if (!dayWiseData[inv.date]) {
        dayWiseData[inv.date] = {
          date: inv.date,
          invoices: [],
          totalInvoiceAmount: 0,
          totalCreditReceived: 0,
          totalBalance: 0
        };
      }
      dayWiseData[inv.date].invoices.push(inv);
      dayWiseData[inv.date].totalInvoiceAmount += inv.invoiceAmount;
      dayWiseData[inv.date].totalCreditReceived += inv.creditReceivedAmount;
      dayWiseData[inv.date].totalBalance += inv.balanceAmount;
    });
    
    // Sort days in descending order
    const sortedDays = Object.keys(dayWiseData).sort((a, b) => new Date(b) - new Date(a));
    const dayWiseReport = sortedDays.map(date => dayWiseData[date]);
    
    // Calculate totals
    const summary = {
      totalInvoiceAmount: invoices.reduce((sum, inv) => sum + inv.invoiceAmount, 0),
      totalCreditReceived: invoices.reduce((sum, inv) => sum + inv.creditReceivedAmount, 0),
      totalBalance: invoices.reduce((sum, inv) => sum + inv.balanceAmount, 0),
      totalInvoices: invoices.length,
      totalDays: dayWiseReport.length
    };
    
    console.log(`[getDayWiseInvoiceReport] Summary:`, summary);
    
    return {
      success: true,
      data: {
        invoices,
        dayWiseReport,
        summary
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
