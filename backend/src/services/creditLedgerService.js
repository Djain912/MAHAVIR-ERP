/**
 * Credit Ledger Service
 * Handles all credit ledger operations with transaction-based accounting
 */

import CreditLedger from '../models/CreditLedger.js';
import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';
import ChequeManagement from '../models/ChequeManagement.js';
import CounterSaleOrder from '../models/CounterSaleOrder.js';
import CreditManagement from '../models/CreditManagement.js';
import CashCollection from '../models/CashCollection.js';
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
 * Get customer's ledger with filters
 */
export const getCustomerLedger = async (customerId, filters = {}) => {
  const query = { customerId };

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

  const ledger = await CreditLedger.find(query)
    .sort({ createdAt: -1 })
    .populate('driverId', 'name phone')
    .populate('chequeId', 'chequeNumber bankName status')
    .populate('createdBy', 'name')
    .lean();

  // Get current balance
  const currentBalance = await CreditLedger.getCurrentBalance(customerId);

  // Calculate totals from ledger entries
  const totalCreditGiven = ledger
    .filter(entry => entry.transactionType === 'CREDIT_GIVEN')
    .reduce((sum, entry) => sum + Math.abs(entry.amount), 0);

  const totalCreditReceived = ledger
    .filter(entry => entry.transactionType === 'CREDIT_RECEIVED')
    .reduce((sum, entry) => sum + Math.abs(entry.amount), 0);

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
    query.customerId = filters.customerId;
  }

  if (filters.customerType) {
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
    query.customerId = filters.customerId;
  }

  if (filters.customerType) {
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
      driverId,
      driverName,
      source,
      collectionId,
      description,
      createdBy
    } = paymentData;

    // Validate inputs
    if (!customerId || !customerType) {
      throw new Error('Customer ID and type are required');
    }
    if (!allocations || allocations.length === 0) {
      throw new Error('At least one invoice allocation is required');
    }
    if (!paymentMode || !['CASH', 'CHEQUE', 'ONLINE'].includes(paymentMode)) {
      throw new Error('Valid payment mode (CASH, CHEQUE, ONLINE) is required');
    }

    // Calculate total allocated
    const totalAllocated = allocations.reduce((sum, a) => sum + parseFloat(a.amount || 0), 0);
    if (Math.abs(totalAllocated - totalAmount) > 0.01) {
      throw new Error(`Total allocated (₹${totalAllocated}) must equal payment amount (₹${totalAmount})`);
    }

    // Validate each invoice has sufficient balance
    for (const allocation of allocations) {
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
        allocations: allocations.map(a => ({
          invoiceNumber: a.invoiceNumber,
          amount: a.amount,
          customerId,
          customerName,
          customerType
        }))
      }], { session });
      
      chequeRecord = chequeRecord[0];
    }

    // Create ledger entries for each invoice allocation
    for (const allocation of allocations) {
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
    for (const allocation of allocations) {
      if (allocation.invoiceNumber && allocation.invoiceNumber.startsWith('CS-')) {
        const order = await CounterSaleOrder.findOne({ 
          orderNumber: allocation.invoiceNumber 
        }).session(session);
        
        if (order) {
          const paymentAmount = parseFloat(allocation.amount);
          const newPaidAmount = (order.paidAmount || 0) + paymentAmount;
          const grandTotal = order.grandTotal || order.totalAmount || 0;
          
          // Determine payment status
          let newPaymentStatus = order.paymentStatus || 'Pending';
          if (newPaidAmount >= grandTotal) {
            newPaymentStatus = 'Paid';
          } else if (newPaidAmount > 0) {
            newPaymentStatus = 'Partial';
          }
          
          await CounterSaleOrder.findByIdAndUpdate(order._id, {
            paidAmount: newPaidAmount,
            paymentStatus: newPaymentStatus,
            lastPaymentDate: new Date(),
            lastPaymentMode: paymentMode
          }, { session });
          
          console.log(`📝 Updated CounterSaleOrder ${allocation.invoiceNumber}: Paid ₹${newPaidAmount}/${grandTotal}, Status: ${newPaymentStatus}`);
        }
      }
    }

    // Update CreditManagement record
    const creditManagementRecord = await CreditManagement.findOne({ customerId }).session(session);
    if (creditManagementRecord) {
      const newOutstanding = Math.max(0, (creditManagementRecord.outstandingBalance || 0) - totalAmount);
      const newTotalReceived = (creditManagementRecord.totalPaymentReceived || 0) + totalAmount;
      
      await CreditManagement.findByIdAndUpdate(creditManagementRecord._id, {
        outstandingBalance: newOutstanding,
        totalPaymentReceived: newTotalReceived,
        lastPaymentDate: new Date(),
        lastPaymentMode: paymentMode
      }, { session });
      
      console.log(`📝 Updated CreditManagement for ${customerName}: Outstanding ₹${newOutstanding}, Total Received ₹${newTotalReceived}`);
    }

    // ============ SYNC TO CASHCOLLECTION.creditAllocations (FOR DRIVER APP) ============
    // This is CRITICAL - driver app fetches credits from CashCollection.creditAllocations
    // When credit is received, we MUST update the receivedAmount in creditAllocations
    for (const allocation of allocations) {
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

    console.log(`✅ Payment of ₹${totalAmount} allocated to ${allocations.length} invoice(s) for ${customerName}`);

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

  return {
    customerId,
    customerType,
    totalOutstanding: outstandingInvoices.reduce((sum, inv) => sum + inv.pendingAmount, 0),
    invoiceCount: outstandingInvoices.length,
    invoices: outstandingInvoices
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
