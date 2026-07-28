import mongoose from 'mongoose';
import CashCollection from '../models/CashCollection.js';
import DriverDispatch from '../models/DriverDispatch.js';
import DriverLoad from '../models/DriverLoad.js';
import Driver from '../models/Driver.js';
import Product from '../models/Product.js';
import ChequeManagement from '../models/ChequeManagement.js';
import { recordBounceRecovery as recordBounceRecoveryEntry } from './chequeManagementService.js';
import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';
import Expense from '../models/Expense.js';
import CounterSaleOrder from '../models/CounterSaleOrder.js';
import CounterSaleCustomer from '../models/CounterSaleCustomer.js';
import CreditManagement from '../models/CreditManagement.js';
import CreditLedger from '../models/CreditLedger.js';
import * as cashManagementService from './cashManagementService.js';
import * as creditManagementService from './creditManagementService.js';
import { createLedgerEntry } from './creditLedgerService.js';
import { boxesPiecesToTotalPieces, totalPiecesToBoxesPieces } from './stockService.js';
import DenominationAdjustment from '../models/DenominationAdjustment.js';
import ManualCashEntry from '../models/ManualCashEntry.js';

const getLocalStartOfDay = (dateString) => {
  if (!dateString) return null;
  return new Date(`${dateString}T00:00:00.000`);
};

const getLocalEndOfDay = (dateString) => {
  if (!dateString) return null;
  return new Date(`${dateString}T23:59:59.999`);
};

const normalizeManualDenominations = (denominations = []) => {
  if (!Array.isArray(denominations)) return [];
  return denominations
    .map((d) => {
      const noteValue = Number(d.noteValue);
      const noteCount = Number(d.noteCount);
      return {
        noteValue,
        noteCount,
        totalAmount: noteValue * noteCount
      };
    })
    .filter((d) => d.noteValue > 0 && d.noteCount !== 0);
};

const mergeDenominationsForCollection = (payments = []) => {
  const denomMap = new Map();
  let totalCoins = 0;

  for (const payment of payments) {
    const denoms = Array.isArray(payment.denominations) ? payment.denominations : [];
    for (const d of denoms) {
      const noteValue = Number(d.noteValue) || 0;
      const noteCount = Number(d.noteCount) || 0;
      if (noteValue <= 0 || noteCount === 0) continue;
      const existing = denomMap.get(noteValue) || { noteValue, noteCount: 0, totalValue: 0 };
      existing.noteCount += noteCount;
      existing.totalValue += noteValue * noteCount;
      denomMap.set(noteValue, existing);
    }
    totalCoins += Number(payment.coins) || 0;
  }

  const mergedDenoms = [...denomMap.values()].sort((a, b) => b.noteValue - a.noteValue);
  return { mergedDenoms, totalCoins };
};

const recomputeCreditPaymentCollectionTotals = (collection) => {
  const payments = Array.isArray(collection.creditPayments) ? collection.creditPayments : [];
  const totalCash = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const { mergedDenoms, totalCoins } = mergeDenominationsForCollection(payments);

  collection.denominations = mergedDenoms;
  collection.coins = totalCoins;
  collection.totalCashCollected = totalCash;
  collection.totalCollected = totalCash;

  collection.grandTotals = collection.grandTotals || {};
  collection.grandTotals.totalCashCollected = totalCash;
  collection.grandTotals.totalCollected = totalCash;

  collection.commonCollection = collection.commonCollection || {};
  collection.commonCollection.creditReceivedCash = totalCash;
  collection.commonCollection.totalCreditReceived = totalCash;
  collection.commonCollection.creditReceivedCashDenominations = mergedDenoms;
  collection.commonCollection.creditReceivedCashCoins = totalCoins;
  collection.commonCollection.combinedCashDenominations = mergedDenoms;
  collection.commonCollection.combinedCashCoins = totalCoins;
  collection.commonCollection.combinedCashTotal = totalCash;
};

/**
 * Generate a unique auto-invoice number in the format INV-DDMMYY-NNN.
 * Queries CreditLedger for the highest existing sequence for today's date prefix,
 * then returns the next available number (e.g. INV-020326-001, INV-020326-002, ...).
 * Also accepts an in-memory counter map so multiple allocations in the same batch
 * don't collide before they're saved to the DB.
 */
const generateAutoInvoiceNumber = async (batchCounter) => {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yy = String(now.getFullYear()).slice(-2);
  const prefix = `INV-${dd}${mm}${yy}`; // e.g. INV-020326

  // Find highest existing sequence in DB for this prefix
  const CreditLedger = (await import('../models/CreditLedger.js')).default;
  const lastEntry = await CreditLedger.findOne(
    { invoiceNumber: { $regex: `^${prefix}-\\d{3}$` } },
    { invoiceNumber: 1 }
  ).sort({ invoiceNumber: -1 }).lean();

  let dbMax = 0;
  if (lastEntry?.invoiceNumber) {
    const seqStr = lastEntry.invoiceNumber.split('-').pop(); // e.g. "007"
    dbMax = parseInt(seqStr, 10) || 0;
  }

  // Also check what we've already generated in this batch
  const batchMax = batchCounter.get(prefix) || 0;

  const nextSeq = Math.max(dbMax, batchMax) + 1;
  batchCounter.set(prefix, nextSeq);

  return `${prefix}-${String(nextSeq).padStart(3, '0')}`;
};

const parseInvoiceBaseNumber = (invoiceNumber) => {
  if (!invoiceNumber || typeof invoiceNumber !== 'string') return invoiceNumber;
  const match = invoiceNumber.match(/^(.*)-(\d{3})$/);
  return match ? match[1] : invoiceNumber;
};

const parseInvoiceSuffixCount = (invoiceNumber) => {
  if (!invoiceNumber || typeof invoiceNumber !== 'string') return 0;
  const match = invoiceNumber.match(/^(.*)-(\d{3})$/);
  return match ? parseInt(match[2], 10) || 0 : 0;
};

const getUniqueInvoiceNumber = (baseInvoiceNum, usedInvoiceNumbers, invoiceNumCounter) => {
  if (!baseInvoiceNum) return baseInvoiceNum;

  let base = baseInvoiceNum;
  let sequence = invoiceNumCounter.get(base) || 0;
  let candidate = base;

  while (usedInvoiceNumbers.has(candidate)) {
    sequence += 1;
    candidate = `${base}-${String(sequence).padStart(3, '0')}`;
  }

  invoiceNumCounter.set(base, sequence);
  usedInvoiceNumbers.add(candidate);
  return candidate;
};

/**
 * Helper to extract ObjectId from string, object, or populated document
 * Handles cases where orderId might be "[object Object]" or a populated object
 */
const extractObjectId = (value) => {
  if (!value) return null;
  
  // If it's already a valid ObjectId, return as is
  if (mongoose.Types.ObjectId.isValid(value) && typeof value !== 'object') {
    return value;
  }
  
  // If it's an object with _id, extract _id
  if (typeof value === 'object' && value._id) {
    return value._id.toString ? value._id.toString() : String(value._id);
  }
  
  // If it's an ObjectId instance
  if (value instanceof mongoose.Types.ObjectId) {
    return value.toString();
  }
  
  // If it's a string that looks like "[object Object]", return null
  if (typeof value === 'string' && value.includes('[object')) {
    console.warn(`⚠️ Invalid ObjectId string detected: "${value}"`);
    return null;
  }
  
  // Check if it's a valid ObjectId string
  if (typeof value === 'string' && mongoose.Types.ObjectId.isValid(value)) {
    return value;
  }
  
  console.warn(`⚠️ Could not extract ObjectId from:`, value);
  return null;
};

/**
 * Clean billCancelItems to ensure orderIds are valid ObjectIds
 */
const cleanBillCancelItems = (items) => {
  if (!items || !Array.isArray(items)) return [];
  
  return items.map(item => ({
    ...item,
    orderId: extractObjectId(item.orderId),
    productId: extractObjectId(item.productId),
  })).filter(item => {
    // Only include items that have valid data
    // Allow negative quantity for crate returns (quantity can be negative when returning crates)
    return item.productName && item.quantity !== undefined && item.quantity !== null && item.quantity !== 0;
  });
};

/**
 * Submit a new cash collection
 */
export const submitCashCollection = async (collectionData) => {
  const { 
    driverId, 
    dispatchId,
    driverLoadId, // New field for DriverLoad system
    collectionDate, 
    denominations, 
    totalCashCollected,
    totalChequeReceived,
    totalOnlineReceived,
    totalCreditGiven,
    creditReceivedCash,
    creditReceivedCheque,
    bounceReceivedCash,
    bounceReceivedCheque,
    counterSalesCash,
    counterSalesCheque,
    emptyBottlesReceived,
    returnedFullCrates,
    returnedEmptyCrates,
    // NEW FIELDS - Bill Cancel Items
    billCancelItems,
    totalBillCancelAmount,
    // OTHER NEW FIELDS
    invoiceNumber,
    outletName,
    salesmanName,
    dailyExpenseAmount,
    expenseNotes,
    expectedCash, 
    notes,
    // NEW V2 FIELDS - Dispatch Type Specific Collections
    dispatchType,
    picklistCollection,
    manualProductsCollection,
    counterSalesCollection,
    commonCollection,
    combinedCollection,
    creditReceived,
    bounceReceived,
    emptyBottlesCollection,
    dailyExpense,
    grandTotals
  } = collectionData;

  console.log('📝 Cash collection data received:', {
    driverId,
    dispatchId,
    driverLoadId,
    hasDriver: !!driverId,
    hasDispatch: !!dispatchId,
    hasDriverLoad: !!driverLoadId,
    denominationsCount: denominations?.length,
    billCancelItemsCount: billCancelItems?.length,
    totalBillCancelAmount,
    // V2 fields
    dispatchType,
    hasPicklistCollection: !!picklistCollection,
    hasManualProductsCollection: !!manualProductsCollection,
    hasCounterSalesCollection: !!counterSalesCollection,
    hasCommonCollection: !!commonCollection,
    hasCombinedCollection: !!combinedCollection,
    hasCreditReceived: !!creditReceived,
    hasBounceReceived: !!bounceReceived,
    hasGrandTotals: !!grandTotals,
    // Credit/Bounce details
    creditReceivedCash: commonCollection?.creditReceivedCash || 0,
    creditReceivedCheque: commonCollection?.creditReceivedCheque || 0,
    bounceReceivedCash: commonCollection?.bounceReceivedCash || 0,
    bounceReceivedCheque: commonCollection?.bounceReceivedCheque || 0,
    emptyBottles: commonCollection?.emptyBottlesReceived || 0,
    dailyExpense: commonCollection?.dailyExpenseAmount || 0
  });

  // DEBUG: Log the full commonCollection object received from driver app
  console.log('🔍 [DEBUG] Full commonCollection received:', JSON.stringify(commonCollection, null, 2));
  
  // DEBUG: Specifically log Credit/Bounce Received Denominations
  console.log('💰 [DENOM DEBUG] Credit Received Cash Denominations:', JSON.stringify(commonCollection?.creditReceivedCashDenominations, null, 2));
  console.log('💰 [DENOM DEBUG] Credit Received Cash Coins:', commonCollection?.creditReceivedCashCoins);
  console.log('💰 [DENOM DEBUG] Bounce Received Cash Denominations:', JSON.stringify(commonCollection?.bounceReceivedCashDenominations, null, 2));
  console.log('💰 [DENOM DEBUG] Bounce Received Cash Coins:', commonCollection?.bounceReceivedCashCoins);

  if (!driverId) {
    throw new Error('Driver ID is required');
  }

  // Either dispatchId or driverLoadId should be provided (or neither for daily collection)
  let dispatch = null;
  let driverLoad = null;

  if (dispatchId) {
    // Old system - validate dispatch
    dispatch = await DriverDispatch.findById(dispatchId);
    if (!dispatch) {
      throw new Error('Dispatch not found');
    }

    console.log('✅ Dispatch found:', {
      dispatchDriverId: dispatch.driverId,
      providedDriverId: driverId
    });

    if (dispatch.driverId.toString() !== driverId.toString()) {
      throw new Error('Dispatch does not belong to this driver');
    }

    // Check if collection already exists for this dispatch
    const existingCollection = await CashCollection.findOne({ dispatchId });
    if (existingCollection) {
      throw new Error('Cash collection already submitted for this dispatch');
    }
  }

  if (driverLoadId) {
    // New system - validate driver load
    driverLoad = await DriverLoad.findById(driverLoadId);
    if (!driverLoad) {
      throw new Error('Driver Load not found');
    }

    console.log('✅ Driver Load found:', {
      loadDriverId: driverLoad.driverId,
      providedDriverId: driverId,
      loadNumber: driverLoad.loadNumber
    });

    if (driverLoad.driverId.toString() !== driverId.toString()) {
      throw new Error('Driver Load does not belong to this driver');
    }

    // Check if collection already exists for this driver load
    const existingCollection = await CashCollection.findOne({ driverLoadId });
    if (existingCollection) {
      throw new Error('Cash collection already submitted for this driver load');
    }
  }

  // Get the last collection for this driver to get previous cumulative variance
  const lastCollection = await CashCollection.findOne({ driverId })
    .sort({ collectionDate: -1, createdAt: -1 })
    .select('cumulativeVariance');
  
  const previousVariance = lastCollection?.cumulativeVariance || 0;

  // Clean billCancelItems to ensure valid ObjectIds
  const cleanedBillCancelItems = cleanBillCancelItems(billCancelItems);
  
  // Clean counterSalesCollection billCancelItems
  const cleanedCounterSalesCollection = counterSalesCollection ? {
    ...counterSalesCollection,
    billCancelItems: cleanBillCancelItems(counterSalesCollection.billCancelItems),
    orders: counterSalesCollection.orders?.map(order => ({
      ...order,
      billCancelItems: cleanBillCancelItems(order.billCancelItems),
    })) || [],
  } : undefined;
  
  // Clean picklistCollection billCancelItems
  const cleanedPicklistCollection = picklistCollection ? {
    ...picklistCollection,
    billCancelItems: cleanBillCancelItems(picklistCollection.billCancelItems),
  } : undefined;

  // Create cash collection with both old and new schema support
  const cashCollection = new CashCollection({
    driverId,
    dispatchId: dispatchId || undefined, // Old system
    driverLoadId: driverLoadId || undefined, // New system
    collectionDate: collectionDate || new Date(),
    denominations,
    coins: collectionData.coins || 0,
    totalCashCollected,
    totalChequeReceived: totalChequeReceived || 0,
    totalOnlineReceived: totalOnlineReceived || 0,
    totalCreditGiven: totalCreditGiven || 0,
    // Use legacy fields OR commonCollection values (driver sends totals in commonCollection)
    creditReceivedCash: creditReceivedCash || commonCollection?.creditReceivedCash || 0,
    creditReceivedCheque: creditReceivedCheque || commonCollection?.creditReceivedCheque || 0,
    bounceReceivedCash: bounceReceivedCash || commonCollection?.bounceReceivedCash || 0,
    bounceReceivedCheque: bounceReceivedCheque || commonCollection?.bounceReceivedCheque || 0,
    counterSalesCash: counterSalesCash || commonCollection?.counterSalesCash || 0,
    counterSalesCheque: counterSalesCheque || commonCollection?.counterSalesCheque || 0,
    emptyBottlesReceived: emptyBottlesReceived || commonCollection?.emptyBottlesReceived || 0,
    returnedFullCrates: returnedFullCrates || 0,
    returnedEmptyCrates: returnedEmptyCrates || 0,
    // NEW FIELDS - Bill Cancel Items (cleaned)
    billCancelItems: cleanedBillCancelItems,
    totalBillCancelAmount: totalBillCancelAmount || 0,
    // OTHER NEW FIELDS
    invoiceNumber: invoiceNumber || '',
    outletName: outletName || '',
    salesmanName: salesmanName || '',
    dailyExpenseAmount: dailyExpenseAmount || 0,
    expenseNotes: expenseNotes || '',
    expectedCash,
    previousVariance,
    notes,
    status: 'Submitted',
    
    // NEW V2 SCHEMA - Dispatch Type Specific Collections (cleaned)
    picklistCollection: cleanedPicklistCollection,
    counterSalesCollection: cleanedCounterSalesCollection,
    manualProductsCollection: manualProductsCollection || undefined,
    commonCollection: commonCollection || undefined,
    
    // COMBINED COLLECTION
    combinedCollection: combinedCollection || undefined,
    
    // CREDIT & BOUNCE RECEIVED (Legacy and New)
    creditReceived: creditReceived || undefined,
    bounceReceived: bounceReceived || undefined,
    
    // EMPTY BOTTLES & DAILY EXPENSE (Legacy)
    emptyBottlesCollection: emptyBottlesCollection || undefined,
    dailyExpense: dailyExpense || undefined,
    
    // GRAND TOTALS
    grandTotals: grandTotals || undefined
  });

  // ========== NEW: CALCULATE DIFF AMOUNT ==========
  let expectedCollection = 0;
  if (driverLoad) {
    expectedCollection = driverLoad.totalExpectedCollection || 0;
  } else if (dispatch) {
    // For old dispatch system, try to get from picklist
    const PickListExtracted = (await import('../models/PickListExtracted.js')).default;
    if (dispatch.pickListId) {
      const picklist = await PickListExtracted.findById(dispatch.pickListId);
      // Use totalCollected (actual expected amount) instead of expectedCollection
      expectedCollection = picklist?.totalCollected || picklist?.expectedCollection || 0;
    }
  }
  
  // Calculate totals for DIFF
  const totalCash = totalCashCollected || 0;
  const totalCheque = totalChequeReceived || 0;
  const totalCredit = totalCreditGiven || 0;
  const billCancel = totalBillCancelAmount || 0;
  const dailyExpenseForCalc = dailyExpenseAmount || (commonCollection?.dailyExpenseAmount || 0);
  
  // Counter sales cash/cheque from Common tab
  const counterCashCommon = parseFloat(counterSalesCash || commonCollection?.counterSalesCash || 0);
  const counterChequeCommon = parseFloat(commonCollection?.counterSalesCheque || 0);

  // DIFF AMOUNT FORMULA: Expected - (Cash + Cheque + Credit + BillCancel + DailyExpense + CounterSalesCommon)
  // Driver accounts for: money collected + credit given + bill cancel items + daily expenses + counter sales cash
  const totalAccountedFor = totalCash + totalCheque + totalCredit + billCancel + dailyExpenseForCalc + counterCashCommon + counterChequeCommon;
  const diffAmount = expectedCollection - totalAccountedFor;
  
  cashCollection.expectedCollection = expectedCollection;
  cashCollection.diffAmount = diffAmount;
  cashCollection.calculationDetails = {
    expectedCollection,
    totalCash,
    totalCheque,
    totalCredit,
    billCancelAmount: billCancel,
    dailyExpense: dailyExpenseForCalc,
    counterCashCommon,
    counterChequeCommon,
    diffAmount
  };
  
  console.log('💰 DIFF Amount Calculated:', {
    expectedCollection,
    totalCash,
    totalCheque,
    totalCredit,
    billCancel,
    dailyExpense: dailyExpenseForCalc,
    counterCashCommon,
    counterChequeCommon,
    diffAmount: diffAmount >= 0 ? `+${diffAmount} EXTRA` : `${diffAmount} SHORT`
  });
  
  // ========== NEW: CALCULATE SEPARATELY FOR EACH SECTION ==========
  // PICKLIST CALCULATION
  if (picklistCollection && driverLoad) {
    const picklistExpected = parseFloat(driverLoad.pickListTotals?.totalCollected || driverLoad.pickListTotals?.totalMrpValue || 0);
    const picklistCash = parseFloat(picklistCollection.cashCollection?.totalCashCollected || 0);
    const picklistCheque = parseFloat(picklistCollection.chequeCollection?.totalChequeReceived || 0);
    const picklistCredit = parseFloat(picklistCollection.creditCollection?.totalCreditGiven || 0);
    const picklistBillCancel = parseFloat(picklistCollection.totalBillCancelAmount || totalBillCancelAmount || 0);
    const picklistExpense = parseFloat(picklistCollection.emptyBottlesCollection?.dailyExpenseAmount || 0);
    
    const picklistNetExpected = picklistExpected + picklistBillCancel;
    const picklistAccountedFor = picklistCash + picklistCheque + picklistCredit + picklistExpense;
    const picklistVariance = picklistExpected - (picklistBillCancel + picklistCash + picklistCheque + picklistCredit + picklistExpense);
    
    cashCollection.picklistCalculation = {
      expected: picklistExpected,
      cash: picklistCash,
      cheque: picklistCheque,
      credit: picklistCredit,
      billCancel: picklistBillCancel,
      dailyExpense: picklistExpense,
      netExpected: picklistNetExpected,
      totalAccountedFor: picklistAccountedFor,
      variance: picklistVariance
    };
    
    console.log('📄 Picklist Calculation:', {
      expected: picklistExpected,
      billCancel: picklistBillCancel,
      netExpected: picklistNetExpected,
      accounted: picklistAccountedFor,
      variance: picklistVariance > 0 ? `+${picklistVariance} SHORT` : `${Math.abs(picklistVariance)} EXTRA`
    });
  }
  
  // COUNTER SALE CALCULATION
  if (counterSalesCollection && driverLoad) {
    const counterExpected = parseFloat(driverLoad.counterSalesTotals?.totalAmount || 0);
    const counterCash = parseFloat(counterSalesCollection.cashCollection?.totalCashCollected || 0);
    const counterCheque = parseFloat(counterSalesCollection.chequeCollection?.totalChequeReceived || 0);
    const counterCredit = parseFloat(counterSalesCollection.creditCollection?.totalCreditGiven || 0);
    const counterBillCancel = parseFloat(counterSalesCollection.billCancelAmount || 0);
    const counterExpense = parseFloat(counterSalesCollection.dailyExpenseAmount || 0);
    
    const counterNetExpected = counterExpected + counterBillCancel;
    const counterAccountedFor = counterCash + counterCheque + counterCredit + counterExpense;
    const counterVariance = counterExpected - (counterBillCancel + counterCash + counterCheque + counterCredit + counterExpense);
    
    cashCollection.counterCalculation = {
      expected: counterExpected,
      cash: counterCash,
      cheque: counterCheque,
      credit: counterCredit,
      billCancel: counterBillCancel,
      dailyExpense: counterExpense,
      netExpected: counterNetExpected,
      totalAccountedFor: counterAccountedFor,
      variance: counterVariance
    };
    
    console.log('🏪 Counter Sale Calculation:', {
      expected: counterExpected,
      billCancel: counterBillCancel,
      netExpected: counterNetExpected,
      accounted: counterAccountedFor,
      variance: counterVariance > 0 ? `+${counterVariance} SHORT` : `${Math.abs(counterVariance)} EXTRA`
    });
  }
  
  // MANUAL PRODUCTS CALCULATION
  if (manualProductsCollection && driverLoad) {
    const manualExpected = parseFloat(driverLoad.manualProductsTotals?.totalValue || 0);
    const manualCash = parseFloat(manualProductsCollection.cashCollection?.totalCashCollected || 0);
    const manualCheque = parseFloat(manualProductsCollection.chequeCollection?.totalChequeReceived || 0);
    const manualCredit = parseFloat(manualProductsCollection.creditCollection?.totalCreditGiven || 0);
    const manualBillCancel = parseFloat(manualProductsCollection.billCancelAmount || 0);
    const manualExpense = parseFloat(manualProductsCollection.dailyExpenseAmount || 0);
    
    const manualNetExpected = manualExpected + manualBillCancel;
    const manualAccountedFor = manualCash + manualCheque + manualCredit + manualExpense;
    const manualVariance = manualExpected - (manualBillCancel + manualCash + manualCheque + manualCredit + manualExpense);
    
    cashCollection.manualCalculation = {
      expected: manualExpected,
      cash: manualCash,
      cheque: manualCheque,
      credit: manualCredit,
      billCancel: manualBillCancel,
      dailyExpense: manualExpense,
      netExpected: manualNetExpected,
      totalAccountedFor: manualAccountedFor,
      variance: manualVariance
    };
    
    console.log('🛍️ Manual Products Calculation:', {
      expected: manualExpected,
      billCancel: manualBillCancel,
      netExpected: manualNetExpected,
      accounted: manualAccountedFor,
      variance: manualVariance > 0 ? `+${manualVariance} SHORT` : `${Math.abs(manualVariance)} EXTRA`
    });
  }
  
  // COMMON COLLECTION CALCULATION
  if (commonCollection) {
    const commonCash = commonCollection.cashCollection?.totalCashCollected || 0;
    const commonCheque = commonCollection.chequeCollection?.totalChequeReceived || 0;
    const commonCredit = commonCollection.creditCollection?.totalCreditGiven || 0;
    const commonCreditReceived = commonCollection.creditReceived || 0;
    const commonBounceReceived = commonCollection.bounceReceived || 0;
    const commonExpense = commonCollection.dailyExpenseAmount || 0;
    
    const commonAccountedFor = commonCash + commonCheque + commonCredit + commonCreditReceived + commonBounceReceived + commonExpense;
    
    cashCollection.commonCalculation = {
      expected: 0, // Common has no expected amount
      cash: commonCash,
      cheque: commonCheque,
      credit: commonCredit,
      creditReceived: commonCreditReceived,
      bounceReceived: commonBounceReceived,
      dailyExpense: commonExpense,
      totalAccountedFor: commonAccountedFor,
      variance: 0 // No variance for common
    };
    
    console.log('💼 Common Collection:', {
      total: commonAccountedFor,
      creditReceived: commonCreditReceived,
      bounceReceived: commonBounceReceived
    });
  }
  
  // ========== RGB CALCULATION — DEFERRED TO SETTLEMENT ==========
  // RGB short/more calculation, RGBTracking upsert, and CRT stock update
  // are NO LONGER done on driver submit. They are performed when the admin
  // saves the settlement in updateCollectionDetails() so that any edits
  // to denominations / amounts are reflected before the final calculation.
  // The raw driver data (emptyBottlesReceived, etc.) is still stored on the
  // CashCollection document for the admin to review.
  console.log('📋 [RGB] Deferred — rgbCalculation, RGBTracking, and CRT stock will be computed on settlement save.');
  
  // ========== BILL CANCEL STOCK - NOT ADDED BACK HERE ==========
  // Stock is NOT restored when driver submits. Admin may update bill cancel items.
  // Stock will be added back when admin saves/updates the collection.
  if (billCancelItems && billCancelItems.length > 0) {
    console.log(`📦 Bill cancel items recorded (${billCancelItems.length} items). Stock will be restored when admin saves collection.`);
  }

  console.log('💾 Saving cash collection with all calculations:', {
    billCancelItemsCount: billCancelItems?.length,
    totalBillCancelAmount,
    diffAmount,
    rgbShort: cashCollection.rgbCalculation?.dayWiseShort || 0
  });
  
  // DEBUG: Log the commonCollection before saving
  console.log('💰 [SAVE DEBUG] commonCollection being saved:', JSON.stringify({
    creditReceivedCash: cashCollection.commonCollection?.creditReceivedCash,
    creditReceivedCashDenominations: cashCollection.commonCollection?.creditReceivedCashDenominations,
    bounceReceivedCash: cashCollection.commonCollection?.bounceReceivedCash,
    bounceReceivedCashDenominations: cashCollection.commonCollection?.bounceReceivedCashDenominations,
    combinedCashDenominations: cashCollection.commonCollection?.combinedCashDenominations,
    combinedCashCoins: cashCollection.commonCollection?.combinedCashCoins,
    combinedCashTotal: cashCollection.commonCollection?.combinedCashTotal
  }, null, 2));

  await cashCollection.save();

  // ========== UPDATE DRIVER LOAD WITH COLLECTION ID ==========
  // This links the settlement to the driver load so we know settlement is saved
  // Also mark status as 'Completed' so driver can be assigned a new load
  if (driverLoadId && driverLoad) {
    await DriverLoad.findByIdAndUpdate(driverLoadId, {
      collectionId: cashCollection._id,
      collectionStatus: 'Partial', // Mark as Partial until fully verified
      status: 'Completed', // Mark load as completed so driver can get new assignment
      completedAt: new Date(),
      totalCollected: cashCollection.totalCashCollected + (cashCollection.totalChequeReceived || 0)
    });
    console.log(`✅ Linked CashCollection ${cashCollection._id} to DriverLoad ${driverLoadId} and marked as Completed`);
  }

  // ========== CRT PRODUCT STOCK UPDATE — DEFERRED TO SETTLEMENT ==========
  // CRT stock is NO LONGER updated on driver submit. It will be updated
  // when admin saves settlement in updateCollectionDetails().
  console.log('📦 [CRT STOCK] Deferred — CRT stock will be updated on settlement save.');

  // DEBUG: Verify saved data (use in-memory doc — no extra DB round-trip needed after save)
  console.log('💰 [VERIFY SAVED] commonCollection after save:', JSON.stringify({
    creditReceivedCash: cashCollection.commonCollection?.creditReceivedCash,
    creditReceivedCashDenominations: cashCollection.commonCollection?.creditReceivedCashDenominations,
    bounceReceivedCash: cashCollection.commonCollection?.bounceReceivedCash,
    bounceReceivedCashDenominations: cashCollection.commonCollection?.bounceReceivedCashDenominations,
    combinedCashDenominations: cashCollection.commonCollection?.combinedCashDenominations,
    combinedCashCoins: cashCollection.commonCollection?.combinedCashCoins,
    combinedCashTotal: cashCollection.commonCollection?.combinedCashTotal
  }, null, 2));

  return await CashCollection.findById(cashCollection._id)
    .populate('driverId', 'name phone')
    .populate('dispatchId');
};

/**
 * Auto-create cheques from cash collection allocations
 * Processes chequeAllocations, creditReceivedAllocations, bounceReceivedAllocations
 */
const autoCreateChequesFromAllocations = async (collection, allocations, source) => {
  if (!allocations || allocations.length === 0) {
    return 0;
  }

  console.log(`💳 Processing ${allocations.length} allocations for auto-creation from ${source}...`);

  const chequesToCreate = [];

  for (const allocation of allocations) {
    try {
      // chequeAllocations schema uses `amount`; creditReceived/bounceReceived use `chequeAmount`
      const chequeAmt = allocation.chequeAmount || allocation.amount || 0;

      // Filter: Must have amount > 0 AND chequeNumber
      if (!chequeAmt || chequeAmt <= 0) {
        console.log(`⏭️ Skipping allocation with no cheque amount (shopName: "${allocation.shopName}", amount: ${chequeAmt})`);
        continue;
      }

      const chequeNum = String(allocation.chequeNumber || '').trim();
      if (!chequeNum || chequeNum === '' || /^0+$/.test(chequeNum)) {
        console.log(`⏭️ Skipping invalid cheque number: "${allocation.chequeNumber}"`);
        continue;
      }

      // SKIP: Don't auto-create cheques for Bounce Recovery source.
      // Recovery cheques are created via recordBounceRecovery to link parent cheque safely.
      // Auto-creating here causes duplicates and misses parent linkage.
      if (source === 'Bounce Recovery') {
        console.log(`⏭️ Skipping auto-create for Bounce Recovery cheque ${chequeNum} - handled by Cheque Management`);
        continue;
      }

      // Check for duplicates scoped to this collection + cheque number
      // (Different customers can legitimately have cheques with the same number)
      const existingCheque = await ChequeManagement.findOne({
        collectionId: collection._id,
        chequeNumber: chequeNum
      });

      if (existingCheque) {
        console.log(`⚠️ Cheque ${chequeNum} already exists for collection ${collection._id}, skipping...`);
        continue;
      }

      // Validate depositDate — guard against invalid date strings
      let depositDate = collection.collectionDate || new Date();
      if (allocation.chequeDate) {
        const parsed = new Date(allocation.chequeDate);
        if (!isNaN(parsed.getTime())) {
          depositDate = parsed;
        }
      }

      // Prepare cheque data
      const chequeData = {
        chequeNumber: chequeNum,
        amount: chequeAmt,
        depositDate: depositDate,
        bankName: (allocation.bankName && allocation.bankName.trim()) ? allocation.bankName.trim() : 'Unknown Bank',
        
        // References
        driverId: collection.driverId,
        driverName: collection.driverName || '',  // persist as string for fast reads
        collectionId: collection._id,
        
        // Shop reference (Retailer OR Wholesaler)
        ...(allocation.shopType === 'Retailer' && allocation.shopId && { retailerId: allocation.shopId }),
        ...(allocation.shopType === 'Wholesaler' && allocation.shopId && { wholesalerId: allocation.shopId }),
        retailerName: allocation.shopName || 'Unknown',
        shopType: allocation.shopType,
        
        // Source tracking
        source: source,
        autoCreated: true,
        createdFrom: 'Cash Collection Auto-Sync',
        
        // Status - Bounce Recovery cheques start as Pending (not Bounced)
        status: 'Pending',
        
        // Recovery tracking - Initialize properly
        totalRecovered: 0,
        outstandingAmount: chequeAmt,
        
        // Bounce Recovery: mark as recovery cheque and link to parent bounced cheque
        ...(source === 'Bounce Recovery' && {
          isRecoveryCheque: true,
          parentChequeId: allocation.bouncedChequeId || null,
          bounceRecoveryMethod: 'Cheque',
          recoveryAmount: chequeAmt,
          recoveryDate: allocation.chequeDate || collection.collectionDate || new Date()
        }),
        
        // Additional details
        remarks: allocation.remarks || `Auto-created from ${source}`,
        
        // Tracking
        createdAt: collection.collectionDate || new Date(),
        updatedAt: new Date()
      };

      chequesToCreate.push(chequeData);
      console.log(`✅ Prepared cheque for creation: ${allocation.chequeNumber}`);
      
    } catch (error) {
      console.error(`❌ Error processing cheque ${allocation.chequeNumber}:`, error.message);
    }
  }

  // Bulk insert cheques
  if (chequesToCreate.length > 0) {
    try {
      const createdCheques = await ChequeManagement.insertMany(chequesToCreate, { ordered: false });
      console.log(`🎉 Auto-created ${createdCheques.length} cheques successfully`);
      return createdCheques.length;
    } catch (error) {
      // Handle bulk insert errors (validation, duplicate key, etc.)
      if (error.insertedDocs && error.insertedDocs.length > 0) {
        console.log(`⚠️ Partial insert: ${error.insertedDocs.length} of ${chequesToCreate.length} cheques created`);
        return error.insertedDocs.length;
      }
      if (error.code === 11000) {
        const successCount = chequesToCreate.length - (error.writeErrors?.length || 0);
        console.log(`⚠️ Some cheques already existed. Created: ${successCount}`);
        return Math.max(successCount, 0);
      }
      console.error('❌ Error bulk creating cheques:', error.message);
      throw new Error(`Failed to create ${chequesToCreate.length} cheques: ${error.message}`);
    }
  }

  return 0;
};

const recordBounceRecoveriesFromAllocations = async (collection, allocations, updatedBy, warnings) => {
  if (!allocations || allocations.length === 0) {
    return 0;
  }

  let recorded = 0;
  for (const allocation of allocations) {
    const bouncedChequeId = allocation.bouncedChequeId || allocation.bouncedCheque?._id;
    if (!bouncedChequeId) {
      warnings.push(`⚠️ Bounce recovery skipped - missing bouncedChequeId for ${allocation.bouncedChequeNumber || 'unknown cheque'}`);
      continue;
    }

    const recoveryMethod = allocation.recoveryMethod || (allocation.chequeAmount > 0 ? 'Cheque' : 'Cash');
    const recoveryAmount = recoveryMethod === 'Cheque'
      ? Number(allocation.chequeAmount || allocation.totalAmount || 0)
      : Number(allocation.cashAmount || allocation.totalAmount || 0);

    if (!recoveryAmount || recoveryAmount <= 0) {
      warnings.push(`⚠️ Bounce recovery skipped - invalid amount for cheque ${allocation.bouncedChequeNumber || allocation.chequeNumber || 'unknown'}`);
      continue;
    }

    const recoveryPayload = {
      recoveryMethod,
      amount: recoveryAmount,
      chequeNumber: recoveryMethod === 'Cheque' ? (allocation.chequeNumber || allocation.recoveryData?.chequeNumber || '') : undefined,
      chequeDate: recoveryMethod === 'Cheque' ? (allocation.chequeDate || allocation.recoveryData?.chequeDate || null) : undefined,
      bankName: recoveryMethod === 'Cheque'
        ? (allocation.recoveryBankName || allocation.bankName || allocation.recoveryData?.bankName || 'Not Specified')
        : undefined,
      collectionId: collection._id,
      remarks: allocation.remarks || allocation.recoveryData?.remarks || ''
    };

    try {
      await recordBounceRecoveryEntry(bouncedChequeId, recoveryPayload, updatedBy);
      recorded += 1;
    } catch (error) {
      warnings.push(`⚠️ Bounce recovery failed for cheque ${allocation.bouncedChequeNumber || allocation.chequeNumber || 'unknown'}: ${error.message}`);
    }
  }

  return recorded;
};

/**
 * Get all cash collections with filters
 */
export const getAllCashCollections = async (filters = {}) => {
  const {
    driverId,
    status,
    startDate,
    endDate,
    page = 1,
    limit = 20,
    includeCounterSales = false, // By default, exclude counter sale collections
    includeCreditPayments = false // By default, exclude credit payment collections
  } = filters;

  const query = {};

  // By default, exclude counter sale collections from driver collections list
  // Counter sale collections have isCounterSaleCollection: true and should appear
  // in Cash Collections page, not Driver Collections page
  if (!includeCounterSales) {
    query.isCounterSaleCollection = { $ne: true };
  }
  
  // By default, exclude credit payment collections from driver collections list
  // Credit payment collections are created when receiving payment from Credit Management
  // They have isCreditPaymentCollection: true
  if (!includeCreditPayments) {
    query.isCreditPaymentCollection = { $ne: true };
  }
  
  console.log(`📋 getAllCashCollections: includeCounterSales=${includeCounterSales}, includeCreditPayments=${includeCreditPayments}`);

  if (driverId) {
    query.driverId = driverId;
  }

  if (status) {
    query.status = status;
  }

  if (startDate || endDate) {
    query.collectionDate = {};
    if (startDate) {
      query.collectionDate.$gte = new Date(startDate);
    }
    if (endDate) {
      const endDateTime = new Date(endDate);
      endDateTime.setHours(23, 59, 59, 999);
      query.collectionDate.$lte = endDateTime;
    }
  }

  const skip = (page - 1) * limit;
  
  console.log(`📋 getAllCashCollections query:`, JSON.stringify(query));

  const [collections, total] = await Promise.all([
    CashCollection.find(query)
      .populate('driverId', 'name phone')
      .populate('dispatchId', 'driverId status pickListId collectionDate driverName') // field projection — avoid fetching entire dispatch doc
      .populate('verifiedBy', 'name')
      .populate('billCancelItems.productId', 'name code')
      .sort({ collectionDate: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    CashCollection.countDocuments(query)
  ]);
  
  console.log(`📋 getAllCashCollections: Found ${total} collections (after filtering)`);
  // Log if any counter sale collections slipped through
  const counterSaleCollections = collections.filter(c => c.isCounterSaleCollection === true);
  if (counterSaleCollections.length > 0) {
    console.log(`⚠️ WARNING: ${counterSaleCollections.length} counter sale collections in results despite filter!`);
  }

  return {
    collections,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  };
};

/**
 * Get cash collection by ID
 */
export const getCashCollectionById = async (collectionId) => {
  const collection = await CashCollection.findById(collectionId)
    .populate('driverId', 'name phone')
    .populate('dispatchId')
    .populate('verifiedBy', 'name')
    .populate('billCancelItems.productId', 'name code')
    .populate({
      path: 'driverLoadId',
      select: 'loadNumber scheduledDate pickListId pickListTotals pickListItems manualProductsTotals counterSalesTotals counterSaleOrders grandTotals route salesMan',
      populate: {
        path: 'pickListId',
        select: 'pickListNumber expectedCollection totalCollected totalItems totalSellQty route salesMan rgbTotalSellQty rgbTotalLoQty'
      }
    });

  if (!collection) {
    throw new Error('Cash collection not found');
  }

  // Populate counter sale order items if not already stored — batch in ONE query instead of N sequential findById calls
  if (collection.counterSalesCollection?.orders?.length > 0) {
    const CounterSaleOrder = (await import('../models/CounterSaleOrder.js')).default;
    const ordersNeedingItems = collection.counterSalesCollection.orders.filter(
      o => (!o.items || o.items.length === 0) && o.counterSaleOrderId
    );
    if (ordersNeedingItems.length > 0) {
      try {
        const ids = ordersNeedingItems.map(o => o.counterSaleOrderId);
        const originalOrders = await CounterSaleOrder.find({ _id: { $in: ids } })
          .select('items orderNumber')
          .lean();
        const orderMap = new Map(originalOrders.map(o => [o._id.toString(), o]));
        for (const order of ordersNeedingItems) {
          const orig = orderMap.get(order.counterSaleOrderId?.toString());
          if (orig?.items) order.items = orig.items;
          if (!order.orderNumber && orig?.orderNumber) order.orderNumber = orig.orderNumber;
        }
      } catch (err) {
        console.warn('Could not batch-populate counter sale order items:', err.message);
      }
    }
  }
  
  // DEBUG: Log the commonCollection denominations when fetching
  console.log('📥 [FETCH DEBUG] Collection ID:', collectionId);
  console.log('📥 [FETCH DEBUG] commonCollection:', JSON.stringify({
    creditReceivedCash: collection.commonCollection?.creditReceivedCash,
    creditReceivedCashDenominations: collection.commonCollection?.creditReceivedCashDenominations,
    bounceReceivedCash: collection.commonCollection?.bounceReceivedCash,
    bounceReceivedCashDenominations: collection.commonCollection?.bounceReceivedCashDenominations,
    combinedCashDenominations: collection.commonCollection?.combinedCashDenominations,
    combinedCashCoins: collection.commonCollection?.combinedCashCoins,
    combinedCashTotal: collection.commonCollection?.combinedCashTotal
  }, null, 2));
  console.log('📥 [FETCH DEBUG] Bounce Received Allocations:', JSON.stringify(collection.bounceReceivedAllocations, null, 2));

  // ── RGB TOTALS REPAIR ─────────────────────────────────────────────────────
  // Ensure pickListTotals.rgbTotalSellQty / rgbTotalLoQty are populated.
  // These were historically stored as 0 because PickListExtracted lacked the
  // schema fields (Mongoose strict-mode silently dropped them).  Now that the
  // schema has been fixed, NEW picklists will store them correctly.  For OLD
  // loads (and any load where the totals are still 0) we repair at read-time:
  //   1. Try computing from pickListItems embedded in the DriverLoad.
  //   2. If that is also empty / 0, fetch the linked PickListExtracted and
  //      compute from its items array, then patch the DriverLoad in-place so
  //      the fix is durable from this call onwards.
  const driverLoad = collection.driverLoadId;
  if (driverLoad && !driverLoad.pickListTotals?.rgbTotalSellQty) {
    // Step 1: Try embedded pickListItems — use proper PCS format (boxes.pieces, pack 24)
    const embeddedItems = driverLoad.pickListItems || [];
    const rgbItemsFromLoad = embeddedItems.filter(item => {
      const cat1 = (item.category1 || '').toUpperCase();
      const cat2 = (item.category2 || '').toUpperCase();
      return cat1.includes('RGB') || cat2.includes('RGB') || item.isRgb;
    });

    // Sum in PIECES (not raw decimal) then convert back to valid boxes.pieces
    const sellPieces = rgbItemsFromLoad.reduce((s, i) => s + boxesPiecesToTotalPieces(i.sellQty || 0, 24), 0);
    const loPieces   = rgbItemsFromLoad.reduce((s, i) => s + boxesPiecesToTotalPieces(i.loQty   || 0, 24), 0);
    let fixedSellQty = sellPieces > 0 ? totalPiecesToBoxesPieces(sellPieces, 24) : 0;
    let fixedLoQty   = loPieces   > 0 ? totalPiecesToBoxesPieces(loPieces,   24) : 0;

    // Step 2: Fall back to the PickListExtracted document
    if (fixedSellQty === 0 && driverLoad.pickListId) {
      try {
        const PickListExtracted = (await import('../models/PickListExtracted.js')).default;
        const pickListIdValue = driverLoad.pickListId?._id || driverLoad.pickListId;
        const plDoc = await PickListExtracted.findById(pickListIdValue)
          .select('rgbTotalSellQty rgbTotalLoQty items')
          .lean();
        if (plDoc) {
          if (plDoc.rgbTotalSellQty) {
            fixedSellQty = plDoc.rgbTotalSellQty;
            fixedLoQty   = plDoc.rgbTotalLoQty || 0;
            // Durably patch DriverLoad with the correct values from PickListExtracted
            await DriverLoad.findByIdAndUpdate(driverLoad._id, {
              $set: {
                'pickListTotals.rgbTotalSellQty': fixedSellQty,
                'pickListTotals.rgbTotalLoQty': fixedLoQty
              }
            });
            console.log(`[RGB REPAIR] Patched driverLoad ${driverLoad._id} from plDoc.rgbTotalSellQty: ${fixedSellQty}`);
          } else if (plDoc.items?.length) {
            const rgbItems = plDoc.items.filter(item => {
              const cat1 = (item.category1 || '').toUpperCase();
              const cat2 = (item.category2 || '').toUpperCase();
              return cat1.includes('RGB') || cat2.includes('RGB') || item.isRgb;
            });
            const plSellPcs = rgbItems.reduce((s, i) => s + boxesPiecesToTotalPieces(i.sellQty || 0, 24), 0);
            const plLoPcs   = rgbItems.reduce((s, i) => s + boxesPiecesToTotalPieces(i.loQty   || 0, 24), 0);
            fixedSellQty = plSellPcs > 0 ? totalPiecesToBoxesPieces(plSellPcs, 24) : 0;
            fixedLoQty   = plLoPcs   > 0 ? totalPiecesToBoxesPieces(plLoPcs,   24) : 0;

            // Durably patch DriverLoad so ALL future reads/previews are correct
            // (regardless of whether pickListItems were already present or not)
            if (fixedSellQty > 0) {
              const patchData = {
                'pickListTotals.rgbTotalSellQty': fixedSellQty,
                'pickListTotals.rgbTotalLoQty': fixedLoQty
              };
              if (embeddedItems.length === 0) {
                patchData.pickListItems = plDoc.items;
              }
              await DriverLoad.findByIdAndUpdate(driverLoad._id, { $set: patchData });
              console.log(`[RGB REPAIR] Patched driverLoad ${driverLoad._id}: rgbSellQty=${fixedSellQty}, rgbLoQty=${fixedLoQty}`);
            }
          }
        }
      } catch (plErr) {
        console.warn('[RGB REPAIR] Could not fetch PickListExtracted:', plErr.message);
      }
    }

    // Inject repaired values into the in-memory object so the response is correct.
    // Use Mongoose .set() to ensure the value is reflected in toJSON() serialization.
    if (fixedSellQty > 0) {
      if (!driverLoad.pickListTotals) {
        driverLoad.set('pickListTotals', { rgbTotalSellQty: fixedSellQty, rgbTotalLoQty: fixedLoQty });
      } else {
        driverLoad.set('pickListTotals.rgbTotalSellQty', fixedSellQty);
        driverLoad.set('pickListTotals.rgbTotalLoQty', fixedLoQty);
      }
      console.log(`[RGB REPAIR] In-memory fix applied: rgbSellQty=${fixedSellQty} for load ${driverLoad._id}`);
    }
  }

  // ── RGB CALCULATION REPAIR ────────────────────────────────────────────────
  // If rgbCalculation was saved with sellQty=0 (stale settlement data) but the
  // driverLoad now has valid RGB totals (repaired above or freshly stored),
  // patch the rgbCalculation in-memory and durably so the frontend shows correct
  // values without needing another settlement save.
  const rgbCalc = collection.rgbCalculation;
  if (rgbCalc && !rgbCalc.sellQty && driverLoad) {
    const repairedSell = driverLoad.pickListTotals?.rgbTotalSellQty || 0;
    const repairedLoad = driverLoad.pickListTotals?.rgbTotalLoQty || 0;
    if (repairedSell > 0) {
      rgbCalc.sellQty = repairedSell;
      rgbCalc.totalRGBLoaded = repairedLoad;

      // Recalculate dayWiseShort from repaired sellQty and existing actualReturn
      const actualReturnVal = rgbCalc.actualReturn || 0;
      const sellPcs = boxesPiecesToTotalPieces(repairedSell, 24);
      const retPcs = actualReturnVal < 0
        ? -boxesPiecesToTotalPieces(Math.abs(actualReturnVal), 24)
        : boxesPiecesToTotalPieces(actualReturnVal, 24);
      const diffPcs = sellPcs - retPcs;
      rgbCalc.dayWiseShort = diffPcs >= 0
        ? totalPiecesToBoxesPieces(diffPcs, 24)
        : -totalPiecesToBoxesPieces(Math.abs(diffPcs), 24);
      rgbCalc.shortMore = rgbCalc.dayWiseShort;

      collection.set('rgbCalculation', rgbCalc);

      // Durable patch so this repair is persisted
      CashCollection.findByIdAndUpdate(collection._id, {
        $set: {
          'rgbCalculation.sellQty': repairedSell,
          'rgbCalculation.totalRGBLoaded': repairedLoad,
          'rgbCalculation.dayWiseShort': rgbCalc.dayWiseShort,
          'rgbCalculation.shortMore': rgbCalc.dayWiseShort
        }
      }).catch(err => console.warn('[RGB CALC REPAIR] Durable patch failed:', err.message));
      console.log(`[RGB CALC REPAIR] Fixed rgbCalculation.sellQty: 0 → ${repairedSell} for collection ${collection._id}`);
    }
  }
  // ── END RGB CALCULATION REPAIR ────────────────────────────────────────────
  // ── END RGB TOTALS REPAIR ─────────────────────────────────────────────────

  return collection;
};

/**
 * Verify a cash collection
 */
export const verifyCashCollection = async (collectionId, verifiedBy, notes) => {
  const collection = await CashCollection.findById(collectionId);

  if (!collection) {
    throw new Error('Cash collection not found');
  }

  if (collection.status !== 'Submitted') {
    throw new Error('Only submitted collections can be verified');
  }

  collection.status = 'Verified';
  collection.verifiedBy = verifiedBy;
  collection.verifiedAt = new Date();
  
  if (notes) {
    collection.notes = collection.notes ? `${collection.notes}\n\nVerification Notes: ${notes}` : `Verification Notes: ${notes}`;
  }

  await collection.save();

  return await CashCollection.findById(collectionId)
    .populate('driverId', 'name phone')
    .populate('dispatchId')
    .populate('verifiedBy', 'name')
    .populate('billCancelItems.productId', 'name code');
};

/**
 * Reconcile a cash collection
 */
export const reconcileCashCollection = async (collectionId, reconciledBy, notes) => {
  const collection = await CashCollection.findById(collectionId);

  if (!collection) {
    throw new Error('Cash collection not found');
  }

  if (collection.status !== 'Verified') {
    throw new Error('Only verified collections can be reconciled');
  }

  collection.status = 'Reconciled';
  
  if (notes) {
    collection.notes = collection.notes ? `${collection.notes}\n\nReconciliation Notes: ${notes}` : `Reconciliation Notes: ${notes}`;
  }

  await collection.save();

  return await CashCollection.findById(collectionId)
    .populate('driverId', 'name phone')
    .populate('dispatchId')
    .populate('verifiedBy', 'name')
    .populate('billCancelItems.productId', 'name code');
};

/**
 * Update cash collection (only if not verified yet)
 */
export const updateCashCollection = async (collectionId, updateData) => {
  console.log('🔵 updateCashCollection called with:', {
    collectionId,
    hasCounterSalesCollection: !!updateData.counterSalesCollection,
    hasPicklistCollection: !!updateData.picklistCollection,
    hasCommonCollection: !!updateData.commonCollection,
    updateDataKeys: Object.keys(updateData)
  });
  
  const collection = await CashCollection.findById(collectionId);

  if (!collection) {
    throw new Error('Cash collection not found');
  }

  // Allow editing in any status except 'Verified' - removed restriction to allow editing before submission
  if (collection.status === 'Verified') {
    throw new Error('Verified collections cannot be updated');
  }

  // SAVE PREVIOUS STATE FOR REVERSAL LOGIC
  // We must capture this BEFORE any mutations occur so we can accurately reverse them if needed.
  const oldCounterSaleBillCancelItems = collection.counterSalesCollection?.billCancelItems ? 
    JSON.parse(JSON.stringify(collection.counterSalesCollection.billCancelItems)) : [];

  const { denominations, expectedCash, notes, coins, totalCash, commonCollection, picklistCollection, counterSalesCollection, recalculateGrandTotals, expectedCollection, denominationType, salesQtyOverrides } = updateData;

  console.log('🔵 Destructured values:', {
    hasCounterSalesCollection: !!counterSalesCollection,
    counterSalesCollectionKeys: counterSalesCollection ? Object.keys(counterSalesCollection) : [],
    expectedAmountFromCounter: counterSalesCollection?.expectedAmount,
    totalExpectedFromCounter: counterSalesCollection?.totalExpected,
    totalCashCollectedFromCounter: counterSalesCollection?.totalCashCollected,
    cashCollectionTotalCash: counterSalesCollection?.cashCollection?.totalCash
  });

  // ✅ UPDATE expectedCollection if provided
  if (expectedCollection !== undefined) {
    console.log('📝 Updating expectedCollection:', expectedCollection);
    collection.expectedCollection = expectedCollection;
  }

  // ✅ UPDATE commonCollection (Credit Received, Bounce Received, Daily Expense)
  if (commonCollection) {
    console.log('📝 Updating commonCollection:', commonCollection);
    
    // Merge with existing commonCollection
    collection.commonCollection = {
      ...collection.commonCollection,
      ...commonCollection
    };
    
    // Also update root-level legacy fields for backward compatibility
    if (commonCollection.creditReceivedCash !== undefined) {
      collection.creditReceivedCash = commonCollection.creditReceivedCash;
    }
    if (commonCollection.creditReceivedCheque !== undefined) {
      collection.creditReceivedCheque = commonCollection.creditReceivedCheque;
    }
    if (commonCollection.bounceReceivedCash !== undefined) {
      collection.bounceReceivedCash = commonCollection.bounceReceivedCash;
    }
    if (commonCollection.bounceReceivedCheque !== undefined) {
      collection.bounceReceivedCheque = commonCollection.bounceReceivedCheque;
    }
    if (commonCollection.dailyExpenseAmount !== undefined) {
      collection.dailyExpenseAmount = commonCollection.dailyExpenseAmount;
    }
    
    // Update grandTotals
    if (collection.grandTotals) {
      collection.grandTotals.totalCreditReceived = (commonCollection.creditReceivedCash || 0) + (commonCollection.creditReceivedCheque || 0);
      collection.grandTotals.totalBounceReceived = (commonCollection.bounceReceivedCash || 0) + (commonCollection.bounceReceivedCheque || 0);
      collection.grandTotals.totalDailyExpense = commonCollection.dailyExpenseAmount || 0;
    }
    
    collection.markModified('commonCollection');
  }
  
  // ✅ UPDATE counterSalesCash/counterSalesCheque (from admin edit form)
  if (updateData.counterSalesCash !== undefined) {
    collection.counterSalesCash = updateData.counterSalesCash;
  }
  if (updateData.counterSalesCheque !== undefined) {
    collection.counterSalesCheque = updateData.counterSalesCheque;
  }
  
  // ✅ UPDATE picklistCollection (Cash, Cheque, Credit from Picklist)
  if (picklistCollection) {
    console.log('📝 Updating picklistCollection:', JSON.stringify(picklistCollection, null, 2));
    console.log('📝 Picklist billCancelItems received:', picklistCollection.billCancelItems?.length || 0, 'items');
    
    // CRITICAL: Set flag to skip pre-save middleware recalculation
    // When admin edits source details, we don't want the pre-save hook to overwrite with recalculated values
    collection.skipPicklistRecalculation = true;
    
    // Convert Mongoose subdocument to plain object first
    const existingPicklist = collection.picklistCollection?.toObject ? 
      collection.picklistCollection.toObject() : 
      (collection.picklistCollection || {});
    
    collection.picklistCollection = {
      ...existingPicklist,
      ...picklistCollection
    };
    
    // Explicitly set billCancelItems if provided
    if (picklistCollection.billCancelItems !== undefined) {
      collection.picklistCollection.billCancelItems = picklistCollection.billCancelItems;
      console.log('📝 Set picklistCollection.billCancelItems:', collection.picklistCollection.billCancelItems?.length || 0, 'items');

      // Item rows are authoritative, including negative crate/RGB adjustments.
      if (picklistCollection.billCancelItems !== undefined) {
        const derivedPicklistBillCancel = (picklistCollection.billCancelItems || []).reduce(
          (sum, item) => sum + (Number(item?.total ?? ((item?.quantity || 0) * (item?.price || 0))) || 0),
          0
        );
        collection.picklistCollection.totalBillCancelAmount = derivedPicklistBillCancel;
        collection.picklistCollection.billCancelAmount = derivedPicklistBillCancel;
        console.log('📝 Derived picklist bill cancel total from items:', derivedPicklistBillCancel);
      }
    }
    
    collection.markModified('picklistCollection');
    collection.markModified('picklistCollection.billCancelItems');
  }

  // ✅ UPDATE editable sales quantity overrides (used for settlement stats + short/more)
  if (salesQtyOverrides) {
    collection.salesQtyOverrides = {
      ...(collection.salesQtyOverrides || {}),
      ...salesQtyOverrides
    };
    collection.markModified('salesQtyOverrides');
  }
  
  // ✅ UPDATE counterSalesCollection (Cash, Cheque, Credit from Counter Sales)
  if (counterSalesCollection) {
    console.log('📝 Updating counterSalesCollection - RECEIVED:', JSON.stringify(counterSalesCollection, null, 2));
    
    // CRITICAL: Set flag to skip pre-save middleware recalculation
    // When admin edits source details, we don't want the pre-save hook to overwrite with aggregated order values
    collection.skipCounterSalesRecalculation = true;
    
    // CRITICAL: Initialize counterSalesCollection if it doesn't exist
    if (!collection.counterSalesCollection) {
      console.log('📝 counterSalesCollection was undefined - INITIALIZING');
      collection.counterSalesCollection = {};
    }
    
    // Convert Mongoose subdocument to plain object first
    const existingCounter = collection.counterSalesCollection?.toObject ? 
      collection.counterSalesCollection.toObject() : 
      (collection.counterSalesCollection || {});
    
    console.log('📝 Existing counterSalesCollection:', {
      totalExpected: existingCounter.totalExpected,
      totalCashCollected: existingCounter.totalCashCollected,
      totalChequeCollected: existingCounter.totalChequeCollected,
      totalCreditGiven: existingCounter.totalCreditGiven,
      totalBillCancelAmount: existingCounter.totalBillCancelAmount,
      totalVariance: existingCounter.totalVariance
    });
    
    // Map frontend field names to schema field names - EXPLICITLY set each field
    // The schema only has: totalExpected, totalBillCancelAmount, totalProductsAddedAmount, 
    // totalCashCollected, totalChequeCollected, totalCreditGiven, totalOnlineCollected, 
    // totalCollected, totalVariance, notes, submittedAt, orders[]
    
    // Determine values - check both frontend naming and schema naming
    const newTotalExpected = counterSalesCollection.expectedAmount ?? counterSalesCollection.totalExpected;
    const newTotalCashCollected = counterSalesCollection.cashCollection?.totalCash ?? counterSalesCollection.totalCashCollected;
    const newTotalChequeCollected = counterSalesCollection.chequeAmount ?? counterSalesCollection.totalChequeCollected;
    const newTotalCreditGiven = counterSalesCollection.creditAmount ?? counterSalesCollection.totalCreditGiven;
    const newTotalBillCancelAmount = counterSalesCollection.billCancelAmount ?? counterSalesCollection.totalBillCancelAmount;
    const newTotalVariance = counterSalesCollection.variance ?? counterSalesCollection.totalVariance;
    
    console.log('📝 New values to set:', {
      newTotalExpected,
      newTotalCashCollected,
      newTotalChequeCollected,
      newTotalCreditGiven,
      newTotalBillCancelAmount,
      newTotalVariance
    });
    
    // Use Mongoose set() method to ensure change detection works properly
    collection.set('counterSalesCollection.totalExpected', newTotalExpected ?? existingCounter.totalExpected ?? 0);
    collection.set('counterSalesCollection.totalCashCollected', newTotalCashCollected ?? existingCounter.totalCashCollected ?? 0);
    collection.set('counterSalesCollection.totalChequeCollected', newTotalChequeCollected ?? existingCounter.totalChequeCollected ?? 0);
    collection.set('counterSalesCollection.totalCreditGiven', newTotalCreditGiven ?? existingCounter.totalCreditGiven ?? 0);
    collection.set('counterSalesCollection.totalBillCancelAmount', newTotalBillCancelAmount ?? existingCounter.totalBillCancelAmount ?? 0);
    collection.set('counterSalesCollection.totalVariance', newTotalVariance ?? existingCounter.totalVariance ?? 0);
    
    // Handle billCancelItems if provided
    if (counterSalesCollection.billCancelItems !== undefined) {
      collection.set('counterSalesCollection.billCancelItems', counterSalesCollection.billCancelItems);
      console.log('📝 Set counterSalesCollection.billCancelItems:', counterSalesCollection.billCancelItems?.length || 0, 'items');

      // Keep order-level billCancelItems in sync with section-level edits.
      // Settlement details prioritizes order items, so stale order data causes edited values to "come back".
      const incomingItems = Array.isArray(counterSalesCollection.billCancelItems)
        ? counterSalesCollection.billCancelItems
        : [];
      const orders = collection.counterSalesCollection?.orders || [];

      if (Array.isArray(orders) && orders.length > 0) {
        const itemTotal = (item) => (item.total || ((item.quantity || 0) * (item.price || 0)));

        for (const order of orders) {
          const orderId = order?._id?.toString() || order?.counterSaleOrderId?.toString() || '';
          const orderNumber = order?.orderNumber || '';

          const matchedItems = incomingItems.filter((item) => {
            const itemOrderId = item?.orderId?.toString() || '';
            const itemOrderNumber = item?.orderNumber || '';
            return (orderId && itemOrderId && itemOrderId === orderId) ||
              (orderNumber && itemOrderNumber && itemOrderNumber === orderNumber);
          });

          order.billCancelItems = matchedItems;
          order.totalBillCancelAmount = matchedItems.reduce((sum, item) => sum + itemTotal(item), 0);
        }

        collection.markModified('counterSalesCollection.orders');
        console.log('📝 Synced counterSalesCollection.orders billCancelItems from section-level edits');
      }
    }
    
    // Recalculate totalCollected
    const totalCollected = (collection.counterSalesCollection.totalCashCollected || 0) + 
      (collection.counterSalesCollection.totalChequeCollected || 0);
    collection.set('counterSalesCollection.totalCollected', totalCollected);
    
    console.log('📝 After update counterSalesCollection:', {
      totalExpected: collection.counterSalesCollection.totalExpected,
      totalCashCollected: collection.counterSalesCollection.totalCashCollected,
      totalChequeCollected: collection.counterSalesCollection.totalChequeCollected,
      totalCreditGiven: collection.counterSalesCollection.totalCreditGiven,
      totalBillCancelAmount: collection.counterSalesCollection.totalBillCancelAmount,
      totalVariance: collection.counterSalesCollection.totalVariance,
      totalCollected: collection.counterSalesCollection.totalCollected,
      billCancelItemsCount: collection.counterSalesCollection.billCancelItems?.length || 0
    });
    
    collection.markModified('counterSalesCollection');
  }

  // ✅ DENOMINATION EDIT: Route based on denominationType ('picklist' | 'common' | undefined for legacy)
  if (denominationType === 'common') {
    // ── COMMON denominations: update commonCollection only, leave picklist untouched ──
    console.log('📝 Updating COMMON denominations (Credit + Bounce combined)');

    if (denominations) {
      collection.commonCollection.combinedCashDenominations = denominations;
    }
    if (coins !== undefined) {
      collection.commonCollection.combinedCashCoins = coins;
    }
    if (totalCash !== undefined) {
      collection.commonCollection.combinedCashTotal = totalCash;
    }
    collection.markModified('commonCollection');
  } else {
    // ── PICKLIST / legacy denominations: existing behaviour ──

    // ✅ UPDATE ROOT-LEVEL denominations (legacy)
    if (denominations) {
      collection.denominations = denominations;
    }

    if (coins !== undefined) {
      collection.coins = coins;
      
      // ✅ SYNC COINS TO V2 STRUCTURES
      if (collection.picklistCollection && collection.picklistCollection.cashCollection) {
        collection.picklistCollection.cashCollection.coins = coins;
        console.log(`✅ Synced coins (₹${coins}) to picklistCollection.cashCollection`);
      }
      if (collection.manualProductsCollection && collection.manualProductsCollection.cashCollection) {
        collection.manualProductsCollection.cashCollection.coins = coins;
      }
    }

    if (totalCash !== undefined) {
      collection.totalCash = totalCash;
      // Also update related fields
      collection.totalCashCollected = totalCash;
      
      // ✅ UPDATE V2 STRUCTURES: Sync cash amounts to V2 collections
      if (collection.picklistCollection && collection.picklistCollection.cashCollection) {
        const oldPicklistCash = collection.picklistCollection.cashCollection.totalCash || 0;
        const oldManualCash = collection.manualProductsCollection?.cashCollection?.totalCash || 0;
        const oldCounterCash = collection.counterSalesCollection?.totalCashCollected || 0;
        const oldTotal = oldPicklistCash + oldManualCash + oldCounterCash;
        
        if (oldTotal > 0) {
          const ratio = totalCash / oldTotal;
          if (collection.picklistCollection.cashCollection && oldPicklistCash > 0) {
            collection.picklistCollection.cashCollection.totalCash = Math.round(oldPicklistCash * ratio);
            if (denominations) {
              collection.picklistCollection.cashCollection.denominations = denominations;
            }
          }
          if (collection.manualProductsCollection?.cashCollection && oldManualCash > 0) {
            collection.manualProductsCollection.cashCollection.totalCash = Math.round(oldManualCash * ratio);
          }
          if (collection.counterSalesCollection && oldCounterCash > 0) {
            collection.counterSalesCollection.totalCashCollected = Math.round(oldCounterCash * ratio);
          }
        } else {
          collection.picklistCollection.cashCollection.totalCash = totalCash;
          if (denominations) {
            collection.picklistCollection.cashCollection.denominations = denominations;
          }
        }
      }
      
      // ✅ UPDATE grandTotals manually since pre-save may not recalculate
      if (collection.grandTotals) {
        collection.grandTotals.totalCashCollected = totalCash;
        collection.grandTotals.totalCollected = totalCash + 
          (collection.grandTotals.totalChequeCollected || 0) + 
          (collection.grandTotals.totalOnlineCollected || 0) + 
          (collection.grandTotals.totalCreditReceived || 0) + 
          (collection.grandTotals.totalBounceReceived || 0);
      }
    }
  }

  if (expectedCash !== undefined) {
    collection.expectedCash = expectedCash;
  }

  if (notes) {
    collection.notes = notes;
  }
  
  // ✅ SYNC TO CASH ALLOCATIONS: If there's only one cash allocation, update its denominations/coins too
  // Skip for common denomination edits – those don't affect cash allocations
  if (denominationType !== 'common' && collection.cashAllocations && collection.cashAllocations.length === 1 && (denominations || coins !== undefined)) {
    const cashAlloc = collection.cashAllocations[0];
    if (denominations) {
      cashAlloc.denominations = denominations;
    }
    if (coins !== undefined) {
      cashAlloc.coins = coins;
    }
    // Recalculate amount if totalCash provided
    if (totalCash !== undefined) {
      cashAlloc.amount = totalCash;
    }
    console.log(`✅ Synced denominations/coins to single cash allocation`);
  }
  
  // Mark the subdocuments as modified so Mongoose saves them
  collection.markModified('picklistCollection');
  collection.markModified('manualProductsCollection');
  collection.markModified('counterSalesCollection');
  collection.markModified('grandTotals');
  collection.markModified('cashAllocations');

  // Keep legacy root billCancelItems in sync with section-level data.
  // This prevents deleted items from reappearing via legacy fallback paths in UI.
  if (picklistCollection !== undefined || counterSalesCollection !== undefined) {
    const mergedBillCancelItems = [
      ...(collection.picklistCollection?.billCancelItems || []),
      ...(collection.counterSalesCollection?.billCancelItems || [])
    ];

    collection.billCancelItems = mergedBillCancelItems;
    collection.totalBillCancelAmount = mergedBillCancelItems.reduce(
      (sum, item) => sum + (item.total || ((item.quantity || 0) * (item.price || 0))),
      0
    );

    collection.markModified('billCancelItems');
    console.log('📝 Synced root billCancelItems from sections:', mergedBillCancelItems.length, 'items');

    const hasEditedPicklistItems = !!(picklistCollection && Object.prototype.hasOwnProperty.call(picklistCollection, 'billCancelItems'));
    const hasEditedCounterItems = !!(counterSalesCollection && Object.prototype.hasOwnProperty.call(counterSalesCollection, 'billCancelItems'));

    // Recompute crate bill-cancel impact after source edits (especially on unlock/re-edit flows).
    if (hasEditedPicklistItems || hasEditedCounterItems) {
      collection.crateBillCancelProcessed = false;
      collection.crateBillCancelCount = 0;
      collection.markModified('crateBillCancelProcessed');
      collection.markModified('crateBillCancelCount');
      console.log('📝 Reset crate bill-cancel recalculation flags after bill-cancel item edits');
    }

    // Auto-revert counter sale bill cancels if they were previously processed and are now being edited
    if (hasEditedCounterItems && collection.counterSaleBillCancelProcessed) {
      console.log('🔄 Counter sale bill cancels edited. Reverting previous processing...');
      const cancelsByOrder = {};
      for (const item of oldCounterSaleBillCancelItems) {
        if (item.orderId) {
          if (!cancelsByOrder[item.orderId]) cancelsByOrder[item.orderId] = [];
          cancelsByOrder[item.orderId].push(item);
        }
      }
      
      const CounterSaleOrder = (await import('../models/CounterSaleOrder.js')).default;
      const creditManagementService = await import('./creditManagementService.js');
      const CreditLedger = (await import('../models/CreditLedger.js')).default;

      for (const [orderId, items] of Object.entries(cancelsByOrder)) {
        try {
          const order = await CounterSaleOrder.findById(orderId);
          if (order) {
            const totalCancelAmount = items.reduce((sum, item) => sum + ((parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0)), 0);
            order.totalAmount = (order.totalAmount || 0) + totalCancelAmount;
            
            // Revert status if it was fully cancelled
            if (order.status === 'Cancelled') {
              order.status = 'Delivered';
            }
            
            // Re-evaluate payment status
            const paidSoFar = (order.paymentDetails || []).reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
            if (paidSoFar >= order.totalAmount && order.totalAmount > 0) {
              order.paymentStatus = 'Paid';
            } else if (paidSoFar > 0) {
              order.paymentStatus = 'Partial';
            } else {
              order.paymentStatus = 'Credited';
            }
            
            order.notes = `${order.notes || ''}\n[Auto] Reverted previous bill cancellation (₹${totalCancelAmount}) due to edit on ${new Date().toISOString().split('T')[0]}`;
            await order.save();

            // Reverse CreditManagement
            await creditManagementService.reverseBillCancellation({
              counterSaleOrderId: orderId,
              orderNumber: order.orderNumber,
              collectionId: collection._id
            }, null).catch(e => console.warn(`⚠️ CM reverse failed for ${orderId}:`, e.message));
          }
        } catch (err) {
          console.error(`❌ Error reverting order ${orderId}:`, err.message);
        }
      }

      // Delete the CreditLedger entries generated by the previous run
      await CreditLedger.deleteMany({
        collectionId: collection._id,
        transactionType: 'BILL_CANCELLED',
        source: 'COUNTER_SALE'
      });

      // Reverse inventory additions
      try {
        const counterSaleRemoveByProductId = new Map();
        for (const item of oldCounterSaleBillCancelItems) {
          const isSpecialItem = /(crate|crt)|\bepc\b|rgb.*bot/i.test(item.productName || item.productCode || '');
          if (item.productId && item.quantity > 0 && !isSpecialItem) {
            const pid = item.productId.toString();
            if (!counterSaleRemoveByProductId.has(pid)) {
              counterSaleRemoveByProductId.set(pid, { qty: 0 });
            }
            counterSaleRemoveByProductId.get(pid).qty += item.quantity;
          }
        }
        
        if (counterSaleRemoveByProductId.size > 0) {
          const Product = (await import('../models/Product.js')).default;
          const { subtractBoxesPieces, extractPackSize } = await import('./stockService.js');
          const csProductDocs = await Product.find({ _id: { $in: [...counterSaleRemoveByProductId.keys()] } });
          
          await Promise.all(csProductDocs.map(async (product) => {
            const { qty: removeQty } = counterSaleRemoveByProductId.get(product._id.toString());
            const previousQty = product.quantity || 0;
            const packSize = extractPackSize(product.packSize);
            const newQty = subtractBoxesPieces(previousQty, removeQty, packSize);
            product.quantity = newQty;
            await product.save();
            console.log(`  🔄 Reverted floor stock: subtracted ${removeQty} (Pack: ${packSize}) → ${previousQty} → ${newQty}`);
          }));
        }
      } catch (invError) {
        console.error('❌ Error reverting inventory for counter sale bill cancels:', invError.message);
      }

      collection.counterSaleBillCancelProcessed = false;
      collection.markModified('counterSaleBillCancelProcessed');
      console.log('✅ Reverted previous counter sale bill cancels and reset processed flag.');
    }
  }

  // ✅ RECALCULATE GRAND TOTALS: When source data is edited, recalculate everything
  if (recalculateGrandTotals) {
    console.log('📊 Recalculating grand totals from source data...');
    
    // Get values from all sources
    const picklistCash = collection.picklistCollection?.cashCollection?.totalCash || 0;
    const picklistCheque = collection.picklistCollection?.chequeCollection?.totalChequeReceived || collection.picklistCollection?.chequeAmount || 0;
    const picklistCredit = collection.picklistCollection?.creditCollection?.totalCreditGiven || collection.picklistCollection?.creditAmount || 0;
    const picklistBillCancel = collection.picklistCollection?.totalBillCancelAmount || collection.picklistCollection?.billCancelAmount || 0;
    
    const counterCash = collection.counterSalesCollection?.totalCashCollected || 0;
    const counterCheque = collection.counterSalesCollection?.totalChequeCollected || 0;
    const counterCredit = collection.counterSalesCollection?.totalCreditGiven || 0;
    const counterBillCancel = collection.counterSalesCollection?.totalBillCancelAmount || 0;
    
    const creditReceivedCash = collection.commonCollection?.creditReceivedCash || collection.creditReceivedCash || 0;
    const creditReceivedCheque = collection.commonCollection?.creditReceivedCheque || collection.creditReceivedCheque || 0;
    const bounceReceivedCash = collection.commonCollection?.bounceReceivedCash || collection.bounceReceivedCash || 0;
    const bounceReceivedCheque = collection.commonCollection?.bounceReceivedCheque || collection.bounceReceivedCheque || 0;
    const dailyExpense = collection.commonCollection?.dailyExpenseAmount || collection.dailyExpenseAmount || 0;
    
    // Calculate totals
    const totalCashCollected = picklistCash + counterCash;
    const totalChequeCollected = picklistCheque + counterCheque;
    const totalCreditGiven = picklistCredit + counterCredit;
    const totalBillCancelAmount = picklistBillCancel + counterBillCancel;
    const totalCreditReceived = creditReceivedCash + creditReceivedCheque;
    const totalBounceReceived = bounceReceivedCash + bounceReceivedCheque;
    
    // What driver accounts for = Cash + Cheque + Credit + BillCancel + DailyExpense
    const totalAccountedFor = totalCashCollected + totalChequeCollected + totalCreditGiven + totalBillCancelAmount + dailyExpense;
    
    // Get expected collection
    const expectedCollection = collection.expectedCollection || 0;
    
    // Variance = Expected - Accounted For (positive = SHORT, negative = EXTRA)
    const diffAmount = expectedCollection - totalAccountedFor;
    
    // Update root-level fields
    collection.totalCashCollected = totalCashCollected;
    collection.totalCash = totalCashCollected;
    collection.totalChequeReceived = totalChequeCollected;
    collection.totalCreditGiven = totalCreditGiven;
    collection.totalBillCancelAmount = totalBillCancelAmount;
    collection.diffAmount = diffAmount;
    
    // Update grandTotals
    if (!collection.grandTotals) {
      collection.grandTotals = {};
    }
    collection.grandTotals.totalCashCollected = totalCashCollected;
    collection.grandTotals.totalChequeCollected = totalChequeCollected;
    collection.grandTotals.totalCreditGiven = totalCreditGiven;
    collection.grandTotals.totalBillCancelAmount = totalBillCancelAmount;
    collection.grandTotals.totalCreditReceived = totalCreditReceived;
    collection.grandTotals.totalBounceReceived = totalBounceReceived;
    collection.grandTotals.totalDailyExpense = dailyExpense;
    collection.grandTotals.totalCollected = totalCashCollected + totalChequeCollected + totalCreditReceived + totalBounceReceived;
    collection.grandTotals.diffAmount = diffAmount;
    
    console.log('📊 Grand Totals Recalculated:', {
      totalCashCollected,
      totalChequeCollected,
      totalCreditGiven,
      totalBillCancelAmount,
      totalCreditReceived,
      totalBounceReceived,
      dailyExpense,
      expectedCollection,
      totalAccountedFor,
      diffAmount: diffAmount >= 0 ? `+${diffAmount} SHORT` : `${diffAmount} EXTRA`
    });
    
    collection.markModified('grandTotals');
  }

  // ========== ADD BACK BILL CANCEL ITEMS TO INVENTORY ==========
  // Stock is added back when admin saves collection details (after potential editing)
  // Uses boxes.pieces arithmetic for proper stock calculation
  // Check if this collection has bill cancel items that haven't been processed yet
  const allBillCancelItems = [
    ...(collection.picklistCollection?.billCancelItems || []),
    ...(collection.counterSalesCollection?.billCancelItems || [])
  ];
  
  console.log('🔴🔴🔴 BILL CANCEL STOCK RESTORATION CHECK 🔴🔴🔴');
  console.log('🔴 allBillCancelItems.length:', allBillCancelItems.length);
  console.log('🔴 billCancelStockProcessed:', collection.billCancelStockProcessed);
  console.log('🔴 allBillCancelItems:', JSON.stringify(allBillCancelItems, null, 2));
  
  // Only process if there are bill cancel items AND stock hasn't been added back yet
  if (allBillCancelItems.length > 0 && !collection.billCancelStockProcessed) {
    const Product = (await import('../models/Product.js')).default;
    const { addBoxesPieces, extractPackSize } = await import('./stockService.js');
    
    console.log(`📦 Adding back ${allBillCancelItems.length} bill cancel items to inventory (boxes.pieces format)...`);
    
    // Accumulate quantities per productId (handles same product appearing in multiple items)
    const addByProductId = new Map();
    for (const item of allBillCancelItems) {
      // Exclude CRT (crate), EPC, and RGB BOTTELS — these are handled by dedicated delta-tracking blocks
      const isSpecialItem = /(crate|crt)|\bepc\b|rgb.*bot/i.test(item.productName || item.productCode || '');
      if (item.productId && item.quantity > 0 && !isSpecialItem) {
        const pid = item.productId.toString();
        if (!addByProductId.has(pid)) {
          addByProductId.set(pid, { qty: 0, labels: [] });
        }
        const entry = addByProductId.get(pid);
        entry.qty += item.quantity;
        entry.labels.push(`${item.productName || item.productCode} x${item.quantity}`);
      }
    }
    
    if (addByProductId.size > 0) {
      // Single batch fetch — replaces N sequential Product.findById calls
      const productDocs = await Product.find({ _id: { $in: [...addByProductId.keys()] } });
      
      // Calculate new quantities and save all products in parallel
      await Promise.all(productDocs.map(async (product) => {
        const { qty: addQty, labels } = addByProductId.get(product._id.toString());
        const previousQty = product.quantity || 0;
        const packSize = extractPackSize(product.packSize);
        const newQty = addBoxesPieces(previousQty, addQty, packSize);
        product.quantity = newQty;
        await product.save();
        console.log(`  ✅ ${labels.join(', ')}: Added ${addQty} back (Pack: ${packSize}) → ${previousQty} → ${newQty}`);
      }));
    }
    
    // Mark as processed so stock isn't added again on future updates
    collection.billCancelStockProcessed = true;
    console.log(`✅ Bill cancel items restored to inventory (boxes.pieces format). Marked as processed.`);
  }

  // ========== CRATE BILL CANCEL: EXTRACT FOR RGB ADJUSTMENT ==========
  // Extract crate bill cancels to adjust RGB calculations separately
  // Crates are not added to floor stock, but DO affect RGB reconciliation
  if (!collection.crateBillCancelProcessed) {
    const crateItems = allBillCancelItems.filter(item => {
      // Match both "Crate" and "CRT" product codes (substring match)
      const isCrateItem = /(crate|crt)/i.test(item.productName || item.productCode || '');
      return isCrateItem && (parseFloat(item.quantity) || 0) !== 0;
    });
    
    if (crateItems.length > 0) {
      // For RGB/CRT adjustment, crate bill-cancel sign matters:
      // Negative qty (-3) = fewer expected empties (reduce by 3)
      // Positive qty (+3) = more expected empties (increase by 3)
      const crateBillCancelQty = crateItems.reduce((sum, item) => {
        const qty = parseFloat(item.quantity) || 0;
        return sum + qty;  // Keep the sign!
      }, 0);
      // CRITICAL FIX: On edit, directly assign the new value (not +=)
      // This ensures that edited bill cancel quantities are properly recalculated
      collection.crateBillCancelCount = crateBillCancelQty;
      console.log(`🍾 Extracted ${crateBillCancelQty} crate(s) from bill cancels for RGB adjustment`);
    } else {
      // No crate items — ensure count is 0
      collection.crateBillCancelCount = 0;
    }
    
    collection.crateBillCancelProcessed = true;
  }
  
  // ========== COUNTER SALE BILL CANCEL: UPDATE ORDER AMOUNTS & CREDIT LEDGER ==========
  // Process counter sale bill cancellations - update order amounts and credit ledger
  const counterSaleBillCancelItems = collection.counterSalesCollection?.billCancelItems || [];
  if (counterSaleBillCancelItems.length > 0 && !collection.counterSaleBillCancelProcessed) {
    console.log(`📋 Processing ${counterSaleBillCancelItems.length} counter sale bill cancel items...`);
    
    const CounterSaleOrder = (await import('../models/CounterSaleOrder.js')).default;
    const CreditLedger = (await import('../models/CreditLedger.js')).default;
    
    // Group cancel items by orderId
    const cancelsByOrder = {};
    for (const item of counterSaleBillCancelItems) {
      if (item.orderId) {
        if (!cancelsByOrder[item.orderId]) {
          cancelsByOrder[item.orderId] = [];
        }
        cancelsByOrder[item.orderId].push(item);
      }
    }
    
    // Batch load all referenced orders — replaces N sequential CounterSaleOrder.findById calls
    const cancelOrderIds = Object.keys(cancelsByOrder);
    const cancelOrderDocs = await CounterSaleOrder.find({ _id: { $in: cancelOrderIds } });
    const cancelOrderMap = new Map(cancelOrderDocs.map(o => [o._id.toString(), o]));
    
    // Process each order's cancellations
    for (const [orderId, items] of Object.entries(cancelsByOrder)) {
      try {
        const order = cancelOrderMap.get(orderId);
        if (!order) {
          console.log(`  ⚠️ Order ${orderId} not found, skipping...`);
          continue;
        }
        
        // Calculate total cancel amount for this order
        const totalCancelAmount = items.reduce((sum, item) => {
          return sum + ((parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0));
        }, 0);
        
        console.log(`  📋 Order ${order.orderNumber}: Cancelling ₹${totalCancelAmount}`);
        
        // Capture ORIGINAL paymentStatus before we modify it
        const originalPaymentStatus = order.paymentStatus;
        const previousAmount = order.totalAmount || 0;
        const newAmount = Math.max(0, previousAmount - totalCancelAmount);
        
        // Update order
        order.totalAmount = newAmount;
        
        // If amount becomes 0, mark as cancelled
        if (newAmount === 0) {
          order.status = 'Cancelled';
          order.notes = `${order.notes || ''}\n[Auto] Fully cancelled due to bill cancellation on ${new Date().toISOString().split('T')[0]}`;
          console.log(`  🗑️ Order ${order.orderNumber} fully cancelled (amount = 0)`);
        } else {
          order.notes = `${order.notes || ''}\n[Auto] Partial cancellation: ₹${totalCancelAmount} on ${new Date().toISOString().split('T')[0]}`;
          console.log(`  ✏️ Order ${order.orderNumber}: Amount reduced from ₹${previousAmount} to ₹${newAmount}`);
        }
        
        await order.save();
        
        // Update Credit Ledger if order was originally on credit
        if (originalPaymentStatus === 'Credited' || originalPaymentStatus === 'Partial') {
          // Create a BILL_CANCELLED entry to reduce credit (use createLedgerEntry so runningBalance is computed correctly)
          try {
            await createLedgerEntry({
              customerId: order.customerId,
              customerName: order.customerName || 'Counter Sale Customer',
              customerType: 'Other', // Counter Sale customers use 'Other' to satisfy validation
              transactionType: 'BILL_CANCELLED',
              amount: -totalCancelAmount, // Negative = reduces outstanding credit
              invoiceNumber: order.orderNumber,
              invoiceDate: collection.collectionDate || new Date(),
              driverId: collection.driverId,
              driverName: collection.driverName,
              source: 'COUNTER_SALE',
              collectionId: collection._id,
              createdAt: collection.collectionDate,
              description: `Bill cancellation for order ${order.orderNumber}. Items: ${items.map(i => `${i.productName} x${i.quantity}`).join(', ')}`
            });
            console.log(`  💳 Credit Ledger updated: -₹${totalCancelAmount} for ${order.customerName}`);
          } catch (ledgerError) {
            console.error(`  ⚠️ CreditLedger BILL_CANCELLED failed for order ${order.orderNumber} (non-fatal):`, ledgerError.message);
          }
        }

        // ========== UPDATE CREDIT MANAGEMENT (outstanding balance) ==========
        try {
          const creditManagementService = await import('./creditManagementService.js');
          await creditManagementService.processBillCancellation({
            counterSaleOrderId: orderId,
            orderNumber: order.orderNumber,
            partyType: 'Counter Sale',
            partyId: order.customerId || order.customerPhone,
            partyName: order.customerName,
            cancelledAmount: totalCancelAmount,
            remarks: `Auto bill cancellation from driver settlement. Items: ${items.map(i => `${i.productName} x${i.quantity}`).join(', ')}`
          });
          console.log(`  📊 CreditManagement updated: -₹${totalCancelAmount} outstanding for ${order.customerName}`);
        } catch (cmError) {
          console.error(`  ⚠️ CreditManagement update failed for order ${orderId} (non-fatal):`, cmError.message);
        }
        
      } catch (orderError) {
        console.error(`  ❌ Error processing order ${orderId}:`, orderError.message);
      }
    }
    
    // ========== RESTORE COUNTER SALE BILL CANCEL ITEMS TO FLOOR STOCK ==========
    // Add quantities back to inventory for counter sale bill cancel items
    console.log(`📦 Adding back counter sale bill cancel items to floor stock...`);
    
    const counterSaleAddByProductId = new Map();
    for (const item of counterSaleBillCancelItems) {
      // Exclude CRT (crate), EPC, and RGB BOTTELS — handled by dedicated delta-tracking blocks
      const isSpecialItem = /(crate|crt)|\bepc\b|rgb.*bot/i.test(item.productName || item.productCode || '');
      if (item.productId && item.quantity > 0 && !isSpecialItem) {
        const pid = item.productId.toString();
        if (!counterSaleAddByProductId.has(pid)) {
          counterSaleAddByProductId.set(pid, { qty: 0, labels: [] });
        }
        const entry = counterSaleAddByProductId.get(pid);
        entry.qty += item.quantity;
        entry.labels.push(`${item.productName || item.productCode} x${item.quantity}`);
      }
    }
    
    if (counterSaleAddByProductId.size > 0) {
      const Product = (await import('../models/Product.js')).default;
      const { addBoxesPieces, extractPackSize } = await import('./stockService.js');
      
      const csProductDocs = await Product.find({ _id: { $in: [...counterSaleAddByProductId.keys()] } });
      
      await Promise.all(csProductDocs.map(async (product) => {
        const { qty: addQty, labels } = counterSaleAddByProductId.get(product._id.toString());
        const previousQty = product.quantity || 0;
        const packSize = extractPackSize(product.packSize);
        const newQty = addBoxesPieces(previousQty, addQty, packSize);
        product.quantity = newQty;
        await product.save();
        console.log(`  ✅ ${labels.join(', ')}: Added ${addQty} back (Pack: ${packSize}) → ${previousQty} → ${newQty}`);
      }));
      
      console.log(`✅ Counter sale bill cancel items restored to floor stock (boxes.pieces format).`);
    }
    
    // Mark as processed
    collection.counterSaleBillCancelProcessed = true;
    console.log(`✅ Counter sale bill cancellations processed.`);
  }

  // 🔍 DEBUG: Log billCancelItems before save
  console.log('🔍 Before save - picklistCollection.billCancelItems:', JSON.stringify(collection.picklistCollection?.billCancelItems || [], null, 2));
  console.log('🔍 Before save - counterSalesCollection.billCancelItems:', JSON.stringify(collection.counterSalesCollection?.billCancelItems || [], null, 2));

  // 🔍 DEBUG: Log counterSalesCollection values before save
  console.log('🟢 FINAL counterSalesCollection before save:', {
    totalExpected: collection.counterSalesCollection?.totalExpected,
    totalCashCollected: collection.counterSalesCollection?.totalCashCollected,
    totalChequeCollected: collection.counterSalesCollection?.totalChequeCollected,
    totalCreditGiven: collection.counterSalesCollection?.totalCreditGiven,
    totalBillCancelAmount: collection.counterSalesCollection?.totalBillCancelAmount,
    totalVariance: collection.counterSalesCollection?.totalVariance
  });

  await collection.save();
  console.log('✅ Collection saved successfully');

  // 🔍 DEBUG: Verify after save (use in-memory doc — already updated by Mongoose after save)
  console.log('🔍 After save - picklistCollection.billCancelItems:', JSON.stringify(collection.picklistCollection?.billCancelItems || [], null, 2));
  console.log('🔍 After save - counterSalesCollection.billCancelItems:', JSON.stringify(collection.counterSalesCollection?.billCancelItems || [], null, 2));
  
  // 🔍 DEBUG: Verify counterSalesCollection values after save
  console.log('🟢 VERIFIED counterSalesCollection after save:', {
    totalExpected: collection.counterSalesCollection?.totalExpected,
    totalCashCollected: collection.counterSalesCollection?.totalCashCollected,
    totalChequeCollected: collection.counterSalesCollection?.totalChequeCollected,
    totalCreditGiven: collection.counterSalesCollection?.totalCreditGiven,
    totalBillCancelAmount: collection.counterSalesCollection?.totalBillCancelAmount,
    totalVariance: collection.counterSalesCollection?.totalVariance
  });

  // ✅ SYNC TO CASH MANAGEMENT: Update denominations in all linked CashManagement records
  if (denominations || totalCash !== undefined || coins !== undefined) {
    try {
      const CashManagement = (await import('../models/CashManagement.js')).default;
      
      // Find all CashManagement records linked to this collection
      const cashMgmtRecords = await CashManagement.find({ collectionId: collectionId });
      
      if (cashMgmtRecords.length > 0) {
        const denominationsFormatted = denominations ? denominations.map(d => ({
          note: d.noteValue,
          count: d.noteCount,
          amount: d.totalValue
        })) : null;
        
        for (const record of cashMgmtRecords) {
          if (denominationsFormatted) {
            record.denominations = denominationsFormatted;
          }
          if (coins !== undefined) {
            record.coins = coins;
          }
          if (totalCash !== undefined) {
            record.amount = totalCash;
          }
          await record.save();
        }
        
        console.log(`✅ Synced denominations/coins to ${cashMgmtRecords.length} CashManagement record(s)`);
      }
    } catch (syncError) {
      console.error('⚠️ Failed to sync to CashManagement:', syncError.message);
      // Don't throw - collection is still updated
    }
  }

  return await CashCollection.findById(collectionId)
    .populate('driverId', 'name phone')
    .populate('dispatchId')
    .populate({
      path: 'driverLoadId',
      select: 'loadNumber scheduledDate pickListId pickListTotals pickListItems counterSalesTotals counterSaleOrders grandTotals route salesMan',
      populate: {
        path: 'pickListId',
        select: 'pickListNumber expectedCollection totalCollected totalItems totalSellQty route salesMan rgbTotalSellQty rgbTotalLoQty'
      }
    });
};

/**
 * Get driver's cash collection statistics
 */
export const getDriverCashStats = async (driverId, startDate, endDate) => {
  const query = { driverId };

  if (startDate || endDate) {
    query.collectionDate = {};
    if (startDate) {
      query.collectionDate.$gte = getLocalStartOfDay(startDate);
    }
    if (endDate) {
      query.collectionDate.$lte = getLocalEndOfDay(endDate);
    }
  }

  const collections = await CashCollection.find(query).sort({ collectionDate: -1, createdAt: -1 }).lean();

  console.log(`📊 Getting stats for driver ${driverId}, found ${collections.length} collections`);

  const stats = {
    totalCollections: collections.length,
    totalCashCollected: 0,
    totalExpectedCash: 0,
    totalVariance: 0,
    cumulativeVariance: 0,
    submitted: 0,
    verified: 0,
    reconciled: 0,
    // Variance Breakdown by Dispatch Type
    varianceBreakdown: {
      picklist: {
        expected: 0,
        collected: 0,
        variance: 0,
        creditGiven: 0,
        billCancelled: 0
      },
      counterSales: {
        expected: 0,
        collected: 0,
        variance: 0,
        creditGiven: 0,
        billCancelled: 0
      }
    },
    // RGB Stats
    rgbStats: {
      totalLoaded: 0,
      totalSold: 0,
      totalReturned: 0,
      dayWiseShort: 0,
      cumulativeShort: 0
    }
  };

  // Get the latest cumulative variance and RGB stats (from most recent collection)
  if (collections.length > 0) {
    stats.cumulativeVariance = collections[0].cumulativeVariance || 0;
    
    // Get Variance Breakdown from latest collection
    const latestCollection = collections[0];
    
    // Picklist Variance Breakdown
    if (latestCollection.picklistCollection) {
      const pc = latestCollection.picklistCollection;
      stats.varianceBreakdown.picklist = {
        expected: pc.expectedAmount || 0,
        collected: pc.totalCollected || 0,
        variance: pc.variance || 0,
        creditGiven: pc.creditAmount || 0,
        billCancelled: pc.totalBillCancelAmount || 0
      };
    }
    
    // Counter Sales Variance Breakdown
    if (latestCollection.counterSalesCollection) {
      const csc = latestCollection.counterSalesCollection;
      stats.varianceBreakdown.counterSales = {
        expected: csc.totalExpected || 0,
        collected: csc.totalCollected || 0,
        variance: csc.totalVariance || 0,
        creditGiven: csc.totalCreditGiven || 0,
        billCancelled: csc.totalBillCancelAmount || 0
      };
    }
    
    console.log(`📊 Variance Breakdown:`, stats.varianceBreakdown);
    
    // Get latest RGB calculation
    if (collections[0].rgbCalculation) {
      let sellQty = collections[0].rgbCalculation.sellQty || 0;
      let totalLoaded = collections[0].rgbCalculation.totalRGBLoaded || 0;
      const actualReturn = collections[0].rgbCalculation.actualReturn || 0;
      
      // FALLBACK: If sellQty is 0, try to calculate from driverLoad
      if (sellQty === 0 && collections[0].driverLoadId) {
        const DriverLoad = (await import('../models/DriverLoad.js')).default;
        const driverLoad = await DriverLoad.findById(collections[0].driverLoadId);
        if (driverLoad) {
          // Try pickListTotals first
          sellQty = driverLoad.pickListTotals?.rgbTotalSellQty || 0;
          totalLoaded = driverLoad.pickListTotals?.rgbTotalLoQty || 0;
          
          // If still 0, calculate from pickListItems
          if (sellQty === 0 && driverLoad.pickListItems?.length > 0) {
            const rgbItems = driverLoad.pickListItems.filter(item => {
              const cat1 = (item.category1 || '').toUpperCase();
              const cat2 = (item.category2 || '').toUpperCase();
              return cat1.includes('RGB') || cat2.includes('RGB') || item.isRgb === true;
            });
            // Sum in pcs format: convert to pieces, sum, convert back
            const totalSellPieces = rgbItems.reduce((sum, item) => sum + boxesPiecesToTotalPieces(item.sellQty || 0, 24), 0);
            sellQty = totalPiecesToBoxesPieces(totalSellPieces, 24);
            const totalLoadPieces = rgbItems.reduce((sum, item) => sum + boxesPiecesToTotalPieces(item.loQty || 0, 24), 0);
            totalLoaded = totalPiecesToBoxesPieces(totalLoadPieces, 24);
            console.log(`📊 RGB Fallback (pcs): sellQty=${sellQty}, loQty=${totalLoaded}`);
          }
        }
      }
      
      // Recalculate short with correct sellQty — PCS FORMAT
      const _sellPcs = boxesPiecesToTotalPieces(sellQty, 24);
      const _retPcs = boxesPiecesToTotalPieces(actualReturn, 24);
      const _diffPcs = _sellPcs - _retPcs;
      const dayWiseShort = _diffPcs >= 0 ? totalPiecesToBoxesPieces(_diffPcs, 24) : -totalPiecesToBoxesPieces(Math.abs(_diffPcs), 24);
      
      stats.rgbStats = {
        totalLoaded: totalLoaded,
        totalSold: sellQty,
        totalReturned: actualReturn,
        dayWiseShort: dayWiseShort,
        cumulativeShort: collections[0].rgbCalculation.cumulativeShort || dayWiseShort
      };
    }
    
    console.log(`📊 Latest collection cumulative variance: ${stats.cumulativeVariance}`);
    console.log(`📊 Latest RGB stats:`, stats.rgbStats);
    console.log(`📊 Latest collection data:`, {
      id: collections[0]._id,
      date: collections[0].collectionDate,
      variance: collections[0].variance,
      previousVariance: collections[0].previousVariance,
      cumulativeVariance: collections[0].cumulativeVariance
    });
  }

  collections.forEach(collection => {
    stats.totalCashCollected += collection.totalCashCollected;
    stats.totalExpectedCash += collection.expectedCash;
    stats.totalVariance += collection.variance;

    if (collection.status === 'Submitted') stats.submitted++;
    if (collection.status === 'Verified') stats.verified++;
    if (collection.status === 'Reconciled') stats.reconciled++;
  });

  console.log(`📊 Returning stats:`, stats);
  return stats;
};

/**
 * Update collection details (cheque, credit, bounce)
 */
export const updateCollectionDetails = async (collectionId, details, updatedBy) => {
  // Warnings array — collects non-fatal issues to relay to the user
  const warnings = [];

  console.log('🔵 [updateCollectionDetails] CALLED with:', {
    collectionId,
    updatedBy,
    detailsKeys: Object.keys(details),
    hasBillCancelledAllocations: !!details.billCancelledAllocations,
    billCancelledCount: details.billCancelledAllocations?.length || 0,
    billCancelledData: details.billCancelledAllocations
  });
  
  const collection = await CashCollection.findById(collectionId);

  if (!collection) {
    throw new Error('Cash collection not found');
  }

  const computeCommonCashTotals = (doc) => {
    const common = doc?.commonCollection || {};
    const hasCombined = Array.isArray(common.combinedCashDenominations) && common.combinedCashDenominations.length > 0;

    const combinedDenoms = hasCombined ? common.combinedCashDenominations : [];
    const combinedCoins = hasCombined ? (common.combinedCashCoins || 0) : 0;

    const legacyCreditDenoms = !hasCombined && Array.isArray(common.creditReceivedCashDenominations)
      ? common.creditReceivedCashDenominations
      : [];
    const legacyBounceDenoms = !hasCombined && Array.isArray(common.bounceReceivedCashDenominations)
      ? common.bounceReceivedCashDenominations
      : [];
    const legacyCreditCoins = !hasCombined ? (common.creditReceivedCashCoins || 0) : 0;
    const legacyBounceCoins = !hasCombined ? (common.bounceReceivedCashCoins || 0) : 0;

    const denomRows = hasCombined ? combinedDenoms : [...legacyCreditDenoms, ...legacyBounceDenoms];
    const denomTotal = denomRows.reduce((sum, d) => sum + ((d.noteValue || 0) * (d.noteCount || 0)), 0) +
      (hasCombined ? combinedCoins : (legacyCreditCoins + legacyBounceCoins));

    const creditCash = common.creditReceivedCash ?? doc?.creditReceivedCash ?? 0;
    const bounceCash = common.bounceReceivedCash ?? doc?.bounceReceivedCash ?? 0;
    const counterCash = common.counterSalesCash ?? doc?.counterSalesCash ?? 0;
    const sourceTotal = creditCash + bounceCash + counterCash;

    const hasDenoms = hasCombined || legacyCreditDenoms.length > 0 || legacyBounceDenoms.length > 0 ||
      combinedCoins !== 0 || legacyCreditCoins !== 0 || legacyBounceCoins !== 0;

    return {
      denomTotal,
      sourceTotal,
      diff: denomTotal - sourceTotal,
      hasDenoms
    };
  };

  const commonCashTotals = computeCommonCashTotals(collection);
  if ((commonCashTotals.hasDenoms || commonCashTotals.sourceTotal > 0) && Math.abs(commonCashTotals.diff) > 0.5) {
    throw new Error(
      `COMMON cash mismatch: denominations ₹${commonCashTotals.denomTotal} vs Credit + Bounce + Counter Sales ₹${commonCashTotals.sourceTotal} (diff ₹${Math.abs(commonCashTotals.diff)})`
    );
  }

  console.log('🔍 Checking segregation status:', {
    collectionId,
    currentStatus: collection.segregationStatus,
    segregatedAt: collection.segregatedAt
  });

  // ✅ BLOCK RE-SUBMISSION: If already fully segregated, don't allow changes
  if (collection.segregationStatus === 'Fully Segregated') {
    console.log('❌ BLOCKED: Collection already fully segregated');
    throw new Error('Collection already segregated. Cannot re-submit bifurcation.');
  }

  // Update fields based on what's provided
  const updateData = {};

  // Cheque details
  if (details.chequeDetails) {
    updateData.chequeNumber = details.chequeDetails.chequeNumber;
    updateData.bankName = details.chequeDetails.bankName;
    updateData.chequeDate = details.chequeDetails.chequeDate;
  }

  // Credit details
  if (details.creditDetails) {
    updateData.creditCustomerName = details.creditDetails.customerName;
    updateData.creditNotes = details.creditDetails.notes;
    if (details.creditDetails.amount !== undefined) {
      updateData.totalCreditGiven = details.creditDetails.amount;
    }
  }

  // Bounce details
  if (details.bounceDetails) {
    updateData.bounceChequeNumber = details.bounceDetails.chequeNumber;
    updateData.bounceDate = details.bounceDetails.bounceDate;
    updateData.bounceReason = details.bounceDetails.reason;
  }

  // Bottles details
  if (details.bottlesDetails) {
    updateData.emptyBottlesReceived = details.bottlesDetails.count;
    updateData.bottlesNotes = details.bottlesDetails.notes;
  }

  // General notes
  if (details.notes !== undefined) {
    updateData.notes = details.notes;
  }

  // ✅ Helper function to clean allocations (convert empty shopId to null)
  const cleanAllocations = (allocations) => {
    if (!allocations || !Array.isArray(allocations)) return allocations;
    return allocations.map(alloc => ({
      ...alloc,
      shopId: alloc.shopId && alloc.shopId !== '' ? alloc.shopId : null
    }));
  };

  // ✅ Helper function to auto-create Retailer/Wholesaler if shopId is null
  const autoCreateCustomerIfNeeded = async (allocation) => {
    // If shopId exists, return as-is
    if (allocation.shopId && allocation.shopId !== '') {
      return allocation;
    }
    
    // If no shopName, can't create customer
    if (!allocation.shopName || allocation.shopName.trim() === '') {
      console.warn('⚠️ Cannot create customer: no shopName provided');
      return allocation;
    }
    
    try {
      const shopType = allocation.shopType || 'Retailer';
      const shopName = allocation.shopName.trim();
      const shopPhone = allocation.shopPhone?.trim() || `9999${Date.now().toString().slice(-6)}`; // Generate unique phone if not provided
      
      console.log(`🆕 Auto-creating ${shopType}: ${shopName}`);
      
      // Check if customer already exists by name (case-insensitive)
      const Model = shopType === 'Wholesaler' ? Wholesaler : Retailer;
      let existingCustomer = await Model.findOne({
        name: { $regex: new RegExp(`^${shopName}$`, 'i') }
      });
      
      // Also check by phone if provided
      if (!existingCustomer && allocation.shopPhone) {
        existingCustomer = await Model.findOne({ phone: allocation.shopPhone });
      }
      
      if (existingCustomer) {
        console.log(`✅ Found existing ${shopType}: ${existingCustomer.name} (${existingCustomer._id})`);
        return {
          ...allocation,
          shopId: existingCustomer._id,
          shopName: existingCustomer.name,
          shopPhone: existingCustomer.phone
        };
      }
      
      // Create new customer
      let newCustomer;
      if (shopType === 'Wholesaler') {
        newCustomer = await Wholesaler.create({
          name: shopName,
          phone: shopPhone,
          address: allocation.address || 'Address pending',
          businessName: shopName,
          city: 'N/A',
          state: 'N/A'
        });
      } else {
        // Default to Retailer
        newCustomer = await Retailer.create({
          name: shopName,
          phone: shopPhone,
          address: allocation.address || 'Address pending',
          route: allocation.route || 'General' // Default route
        });
      }
      
      console.log(`✅ Created new ${shopType}: ${newCustomer.name} (${newCustomer._id})`);
      
      return {
        ...allocation,
        shopId: newCustomer._id,
        shopPhone: newCustomer.phone
      };
    } catch (error) {
      console.error(`❌ Failed to auto-create customer: ${error.message}`);
      // Return original allocation, it will be saved without shopId
      return allocation;
    }
  };

  // ✅ Process allocations and auto-create customers where needed
  const processAllocationsWithCustomerCreation = async (allocations) => {
    if (!allocations || !Array.isArray(allocations)) return allocations;
    const processed = [];
    for (const alloc of allocations) {
      const processedAlloc = await autoCreateCustomerIfNeeded(alloc);
      processed.push({
        ...processedAlloc,
        shopId: processedAlloc.shopId && processedAlloc.shopId !== '' ? processedAlloc.shopId : null
      });
    }
    return processed;
  };

  // ✅ BIFURCATION/ALLOCATION ARRAYS
  if (details.cashAllocations !== undefined) {
    updateData.cashAllocations = cleanAllocations(details.cashAllocations);
    console.log(`💵 Saving ${details.cashAllocations.length} cash allocations`);
  }

  if (details.chequeAllocations !== undefined) {
    // Cheque allocations may need customer creation for credit ledger
    updateData.chequeAllocations = await processAllocationsWithCustomerCreation(details.chequeAllocations);
    console.log(`💳 Saving ${details.chequeAllocations.length} cheque allocations`);
  }

  if (details.creditAllocations !== undefined) {
    // Credit allocations need customer creation for credit ledger
    updateData.creditAllocations = await processAllocationsWithCustomerCreation(details.creditAllocations);
    console.log(`📝 Saving ${details.creditAllocations.length} credit allocations`);
  }

  if (details.previousCredits !== undefined) {
    updateData.previousCredits = await processAllocationsWithCustomerCreation(details.previousCredits);
    console.log(`📋 Saving ${details.previousCredits.length} previous credits`);
  }

  if (details.creditReceivedAllocations !== undefined) {
    // Credit received allocations need customer creation for credit ledger
    updateData.creditReceivedAllocations = await processAllocationsWithCustomerCreation(details.creditReceivedAllocations);
    console.log(`✅ Saving ${details.creditReceivedAllocations.length} credit received allocations`);
  }

  if (details.bounceReceivedAllocations !== undefined) {
    console.log(`⚠️ Saving ${details.bounceReceivedAllocations.length} bounce received allocations`);
    console.log('⚠️ DEBUG: RAW bounce allocations from frontend:', JSON.stringify(details.bounceReceivedAllocations, null, 2));
    
    // Bounce received allocations need customer creation for credit ledger
    updateData.bounceReceivedAllocations = await processAllocationsWithCustomerCreation(details.bounceReceivedAllocations);
    
    console.log('⚠️ DEBUG: Bounce allocations AFTER processAllocationsWithCustomerCreation:', JSON.stringify(updateData.bounceReceivedAllocations, null, 2));
    
    // Ensure all bounce-specific fields are explicitly preserved
    updateData.bounceReceivedAllocations = updateData.bounceReceivedAllocations.map(alloc => {
      const { id, ...rest } = alloc; // Remove React's 'id' key (not Mongoose '_id')
      return {
        ...rest,
        // Explicitly include bounce-specific fields that might get lost
        bouncedChequeId: alloc.bouncedChequeId || null,
        bouncedChequeNumber: alloc.bouncedChequeNumber || '',
        customerName: alloc.customerName || '',
        originalAmount: alloc.originalAmount || 0,
        originalBankName: alloc.originalBankName || '',
        totalAmount: alloc.totalAmount || ((alloc.cashAmount || 0) + (alloc.chequeAmount || 0)),
        outstandingBefore: alloc.outstandingBefore || 0,
        outstandingAfter: alloc.outstandingAfter || 0,
        recoveryMethod: alloc.recoveryMethod || (alloc.cashAmount > 0 ? 'Cash' : 'Cheque'),
        recoveryBankName: alloc.recoveryBankName || '',
        status: alloc.status || 'Pending',
        recoveryData: alloc.recoveryData || null
      };
    });
    
    console.log('⚠️ DEBUG: FINAL bounce allocations to save:', JSON.stringify(updateData.bounceReceivedAllocations, null, 2));
  }

  // ✅ BILL CANCELLED ALLOCATIONS (Counter Sales)
  if (details.billCancelledAllocations !== undefined) {
    updateData.billCancelledAllocations = details.billCancelledAllocations;
    
    // CRITICAL FIX: Also map to counterSalesCollection.billCancelItems for stock restoration
    // Ensure the nested object exists first
    if (!updateData.counterSalesCollection) {
      updateData.counterSalesCollection = collection.counterSalesCollection || {};
    }
    // Directly set billCancelItems on the nested object
    updateData.counterSalesCollection.billCancelItems = details.billCancelledAllocations;
    
    // CRITICAL FIX: Reset the billCancelStockProcessed flag so new/updated items trigger stock update
    updateData.billCancelStockProcessed = false;
    
    // NOTE: Do NOT reset crateBillCancelProcessed/Count here — the extraction already ran earlier in this
    // function (hasEditedPicklistItems || hasEditedCounterItems path) and saved the correct count via
    // collection.save(). Resetting via updateData overwrites the correct value to 0 in findByIdAndUpdate,
    // making CRT floor stock deltas wrong on every subsequent edit (increases appear to work but
    // decreases silently fail because previousApplied is tracked without the crate adjustment).
    
    // CRITICAL FIX: Also reset counterSaleBillCancelProcessed flag so counter sale bill cancels are recalculated on edit
    updateData.counterSaleBillCancelProcessed = false;
    
    console.log(`🚫 Saving ${details.billCancelledAllocations.length} bill cancelled allocations`);
    console.log(`🚫 DEBUG - billCancelItems to save:`, JSON.stringify(details.billCancelledAllocations, null, 2));
  }

  // ✅ SEGREGATION STATUS - Auto-calculate based on bifurcation
  // Use grandTotals if available, otherwise fallback to legacy fields
  const cashTotal = collection.grandTotals?.totalCashCollected || collection.totalCashCollected || 0;
  const chequeTotal = collection.grandTotals?.totalChequeCollected || collection.totalChequeReceived || 0;
  const creditTotal = collection.grandTotals?.totalCreditGiven || collection.totalCreditGiven || 0;
  const creditReceivedBase = collection.grandTotals?.totalCreditReceived || 
    (collection.commonCollection?.totalCreditReceived) ||
    ((collection.creditReceivedCash || 0) + (collection.creditReceivedCheque || 0));
  // FIX: Include counter sales from commonCollection — matches frontend getRemainingCreditReceived() logic
  // Without this, editing source data sets commonCollection.counterSalesCash/Cheque but backend
  // didn't count them in the segregation total, causing status to revert to Partially Segregated.
  const counterSalesFromCommon = (collection.commonCollection?.counterSalesCash || 0) +
    (collection.commonCollection?.counterSalesCheque || 0);
  const creditReceivedTotal = creditReceivedBase + counterSalesFromCommon;
  const bounceReceivedTotal = collection.grandTotals?.totalBounceReceived ||
    (collection.commonCollection?.totalBounceReceived) ||
    ((collection.bounceReceivedCash || 0) + (collection.bounceReceivedCheque || 0));
  
  console.log('📊 Segregation Calculation:', {
    cashTotal,
    chequeTotal,
    creditTotal,
    creditReceivedTotal,
    bounceReceivedTotal
  });

  if (details.cashAllocations || details.chequeAllocations || details.creditAllocations || 
      details.creditReceivedAllocations || details.bounceReceivedAllocations) {
    
    const cashAllocated = (details.cashAllocations || []).reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
    const chequeAllocated = (details.chequeAllocations || []).reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
    const creditAllocated = (details.creditAllocations || []).reduce((sum, item) => sum + (parseFloat(item.creditAmount) || 0), 0);
    const creditReceivedAllocated = (details.creditReceivedAllocations || []).reduce((sum, item) => 
      sum + (parseFloat(item.cashAmount) || 0) + (parseFloat(item.chequeAmount) || 0), 0);
    const bounceReceivedAllocated = (details.bounceReceivedAllocations || []).reduce((sum, item) => 
      sum + (parseFloat(item.cashAmount) || 0) + (parseFloat(item.chequeAmount) || 0), 0);

    // ✅ CASH GOES TO CASH MANAGEMENT AUTOMATICALLY - No need to bifurcate cash
    // So we consider cash as "fully segregated" by default
    const isCashFullySegregated = true; // Cash goes to Cash Management automatically
    const isChequeFullySegregated = chequeTotal === 0 || Math.abs(chequeTotal - chequeAllocated) < 0.01;
    const isCreditFullySegregated = creditTotal === 0 || Math.abs(creditTotal - creditAllocated) < 0.01;
    const isCreditReceivedFullySegregated = creditReceivedTotal === 0 || Math.abs(creditReceivedTotal - creditReceivedAllocated) < 0.01;
    const isBounceReceivedFullySegregated = bounceReceivedTotal === 0 || Math.abs(bounceReceivedTotal - bounceReceivedAllocated) < 0.01;

    console.log('📊 Segregation Check:', {
      cashTotal,
      cashAllocated,
      chequeTotal,
      chequeAllocated,
      creditTotal,
      creditAllocated,
      creditReceivedTotal,
      creditReceivedAllocated,
      bounceReceivedTotal,
      bounceReceivedAllocated,
      isCashFullySegregated: '(auto - goes to Cash Mgmt)',
      isChequeFullySegregated,
      isCreditFullySegregated,
      isCreditReceivedFullySegregated,
      isBounceReceivedFullySegregated
    });

    if (isCashFullySegregated && isChequeFullySegregated && isCreditFullySegregated && 
        isCreditReceivedFullySegregated && isBounceReceivedFullySegregated) {
      updateData.segregationStatus = 'Fully Segregated';
      updateData.segregatedBy = updatedBy;
      // Preserve the original segregatedAt date — only set it if this is the first time
      if (!collection.segregatedAt) {
        updateData.segregatedAt = new Date();
      }
      console.log('✅ Setting status to: Fully Segregated');
    } else if (cashAllocated > 0 || chequeAllocated > 0 || creditAllocated > 0 || 
               creditReceivedAllocated > 0 || bounceReceivedAllocated > 0) {
      updateData.segregationStatus = 'Partially Segregated';
      console.log('⚠️ Setting status to: Partially Segregated');
    } else {
      updateData.segregationStatus = 'Pending';
      console.log('⏳ Setting status to: Pending');
    }
  }

  // Capture transaction history for bifurcation
  const userDetails = await Driver.findById(updatedBy).select('name role').lean();
  
  const transactionEntry = {
    action: 'Bifurcated',
    timestamp: new Date(),
    userId: updatedBy,
    userName: userDetails ? userDetails.name : 'Unknown',
    userRole: userDetails ? userDetails.role : 'Unknown',
    changes: {
      segregationStatus: updateData.segregationStatus
    },
    metadata: {
      cashAllocations: details.cashAllocations ? details.cashAllocations.length : 0,
      chequeAllocations: details.chequeAllocations ? details.chequeAllocations.length : 0,
      creditAllocations: details.creditAllocations ? details.creditAllocations.length : 0,
      creditReceivedAllocations: details.creditReceivedAllocations ? details.creditReceivedAllocations.length : 0,
      bounceReceivedAllocations: details.bounceReceivedAllocations ? details.bounceReceivedAllocations.length : 0,
      billCancelledAllocations: details.billCancelledAllocations ? details.billCancelledAllocations.length : 0
    },
    remarks: 'Collection bifurcation completed'
  };

  // Update the collection with transaction history
  const updatedCollection = await CashCollection.findByIdAndUpdate(
    collectionId,
    { 
      ...updateData, 
      updatedBy, 
      updatedAt: new Date(),
      $push: { transactionHistory: transactionEntry }
    },
    { new: true, runValidators: true }
  )
    .populate('driverId', 'name phone')
    .populate('dispatchId');

  // 🔍 DEBUG: Verify bill cancel items were saved
  console.log('🔍 AFTER SAVE - counterSalesCollection.billCancelItems:', JSON.stringify(updatedCollection.counterSalesCollection?.billCancelItems, null, 2));
  console.log('🔍 AFTER SAVE - billCancelStockProcessed flag:', updatedCollection.billCancelStockProcessed);


  // ────────────────────────────────────────────────────────────────────────────
  // PRESERVE EXISTING INVOICE NUMBERS before the cleanup wipes them.
  // Key: `${customerId}|${amount.toFixed(2)}` → ordered array of invoice numbers.
  // Used below in the credit allocation loop to re-use the same invoice numbers
  // when admin unlocks and re-saves an unchanged settlement.
  // ────────────────────────────────────────────────────────────────────────────
  const preservedCreditGivenInvoices = new Map();
  try {
    const priorEntries = await CreditLedger.find({
      collectionId: updatedCollection._id,
      transactionType: 'CREDIT_GIVEN',
      source: 'COLLECTION_BIFURCATION'
    }).select('customerId amount invoiceNumber').lean();
    priorEntries.forEach(entry => {
      const key = `${entry.customerId?.toString() || ''}|${Number(entry.amount || 0).toFixed(2)}`;
      if (!preservedCreditGivenInvoices.has(key)) preservedCreditGivenInvoices.set(key, []);
      preservedCreditGivenInvoices.get(key).push(entry.invoiceNumber);
    });
    if (priorEntries.length > 0) {
      console.log(`📋 Preserved ${priorEntries.length} existing CREDIT_GIVEN invoice numbers for re-use on re-save`);
    }
  } catch (preserveError) {
    console.warn('⚠️ Could not preserve invoice numbers (non-fatal):', preserveError.message);
  }

  // ✅ IDEMPOTENT CLEANUP: Delete any previously-created CreditLedger entries and
  // pending ChequeManagement records for this collection so re-submission after
  // an unlock doesn't create duplicates.
  try {
    const deletedLedger = await CreditLedger.deleteMany({
      collectionId: updatedCollection._id,
      source: { $in: ['COLLECTION_BIFURCATION', 'CREDIT_RECOVERY', 'BILL_CANCELLED'] }
    });
    const deletedCheques = await ChequeManagement.deleteMany({
      collectionId: updatedCollection._id,
      status: 'Pending'
    });
    // Also pull stale transactions from CreditManagement summary records
    await CreditManagement.updateMany(
      { 'transactions.collectionId': updatedCollection._id },
      { $pull: { transactions: { collectionId: updatedCollection._id } } }
    );
    if (deletedLedger.deletedCount > 0 || deletedCheques.deletedCount > 0) {
      console.log(`🧹 Pre-submit cleanup: removed ${deletedLedger.deletedCount} ledger entries + ${deletedCheques.deletedCount} pending cheques for collection ${updatedCollection._id}`);
    }
  } catch (cleanupError) {
    console.warn('⚠️ Pre-submit cleanup failed (non-fatal):', cleanupError.message);
  }

  // ✅ AUTO-CREATE CHEQUES FROM ALL SOURCES
  let totalChequesCreated = 0;
  
  try {
    // Source 1: Cheque Allocations (bifurcated tab) - use updateData for processed allocations
    const processedChequeAllocations = updateData.chequeAllocations || [];
    if (processedChequeAllocations.length > 0) {
      const created = await autoCreateChequesFromAllocations(
        updatedCollection,
        processedChequeAllocations,
        'Direct Collection'
      );
      totalChequesCreated += created;
    }

    // Source 2: Credit Received Allocations (with cheques) - use updateData
    const processedCreditReceivedForCheques = updateData.creditReceivedAllocations || [];
    if (processedCreditReceivedForCheques.length > 0) {
      const created = await autoCreateChequesFromAllocations(
        updatedCollection,
        processedCreditReceivedForCheques,
        'Credit Recovery'
      );
      totalChequesCreated += created;
    }

    // Source 3: Bounce Received Allocations (with cheques) - use updateData
    const processedBounceReceivedForCheques = updateData.bounceReceivedAllocations || [];
    if (processedBounceReceivedForCheques.length > 0) {
      const recorded = await recordBounceRecoveriesFromAllocations(
        updatedCollection,
        processedBounceReceivedForCheques,
        updatedBy,
        warnings
      );
      totalChequesCreated += recorded;
    }

    // Source 4: OLD Single Cheque Details (backward compatibility)
    if (details.chequeDetails && details.chequeDetails.chequeNumber) {
      console.log('📄 Processing old single cheque details format...');
      
      const existingCheque = await ChequeManagement.findOne({
        chequeNumber: details.chequeDetails.chequeNumber
      });

      if (!existingCheque) {
        await ChequeManagement.create({
          chequeNumber: details.chequeDetails.chequeNumber,
          amount: details.chequeDetails.amount || 0,
          depositDate: details.chequeDetails.chequeDate || updatedCollection.collectionDate || new Date(),
          bankName: details.chequeDetails.bankName || 'Unknown Bank',
          driverId: updatedCollection.driverId,
          collectionId: updatedCollection._id,
          source: 'Direct Collection',
          autoCreated: true,
          createdFrom: 'Cash Collection (Old Format)',
          status: 'Pending',
          totalRecovered: 0,
          outstandingAmount: details.chequeDetails.amount || 0,
          remarks: 'Migrated from old single cheque format'
        });
        totalChequesCreated++;
        console.log('✅ Created cheque from old format');
      }
    }

    if (totalChequesCreated > 0) {
      console.log(`🎉 Total cheques auto-created from ALL sources: ${totalChequesCreated}`);
    }
  } catch (error) {
    console.error('❌ Error auto-creating cheques:', error.message);
    warnings.push(`⚠️ Cheque creation failed: ${error.message}. Please check Cheque Management.`);
  }

  // Log final segregation status
  console.log(`📊 Collection updated successfully`);
  console.log(`   - Segregation Status: ${updatedCollection.segregationStatus}`);
  console.log(`   - Cash Allocations: ${updatedCollection.cashAllocations?.length || 0}`);
  console.log(`   - Cheque Allocations: ${updatedCollection.chequeAllocations?.length || 0}`);
  console.log(`   - Credit Allocations: ${updatedCollection.creditAllocations?.length || 0}`);
  console.log(`   - Credit Received: ${updatedCollection.creditReceivedAllocations?.length || 0}`);
  console.log(`   - Bounce Received: ${updatedCollection.bounceReceivedAllocations?.length || 0}`);
  console.log(`   - Bill Cancelled: ${updatedCollection.billCancelledAllocations?.length || 0}`);
  console.log('📊 DEBUG: Saved Bounce Allocations:', JSON.stringify(updatedCollection.bounceReceivedAllocations, null, 2));
  // ============================
  // AUTO-CREATE CASH MANAGEMENT ENTRIES
  // ============================
  try {
    let totalCashEntriesCreated = 0;
    
    // Get total cash from the collection
    const collectionTotalCash = updatedCollection.grandTotals?.totalCashCollected || 
                                updatedCollection.totalCashCollected || 
                                updatedCollection.totalCash || 0;
    
    if (details.cashAllocations && details.cashAllocations.length > 0) {
      // User provided explicit cash allocations - create entry for each
      console.log(`💰 Processing ${details.cashAllocations.length} cash allocations...`);
      for (const allocation of details.cashAllocations) {
        await cashManagementService.createCashEntry({
          collectionId: updatedCollection._id,
          retailerId: allocation.shopId,
          driverId: updatedCollection.driverId,
          amount: allocation.amount,
          collectionDate: updatedCollection.collectionDate,
          source: 'Direct Collection',
          expectedAmount: allocation.amount,
          variance: 0,
          reconciliationStatus: 'Pending',
          remarks: allocation.remarks || '',
          denominations: updatedCollection.denominations || [],
          coins: updatedCollection.coins || 0,
          createdBy: updatedBy
        });
        totalCashEntriesCreated++;
      }
      console.log(`✅ Created ${totalCashEntriesCreated} cash management entries from allocations`);
    } else if (collectionTotalCash > 0) {
      // No explicit allocations but there IS cash - create single auto-entry
      console.log(`💰 No explicit cash allocations, creating auto-entry for total cash: ₹${collectionTotalCash}`);
      
      // Check if entry already exists for this collection
      const CashManagement = (await import('../models/CashManagement.js')).default;
      const existingEntry = await CashManagement.findOne({ collectionId: updatedCollection._id });
      
      if (!existingEntry) {
        await cashManagementService.createCashEntry({
          collectionId: updatedCollection._id,
          driverId: updatedCollection.driverId._id || updatedCollection.driverId,
          amount: collectionTotalCash,
          collectionDate: updatedCollection.collectionDate,
          source: 'Direct Collection',
          expectedAmount: collectionTotalCash,
          variance: 0,
          reconciliationStatus: 'Pending',
          remarks: `Auto-created from driver collection bifurcation`,
          denominations: (updatedCollection.denominations || []).map(d => ({
            note: d.noteValue,
            count: d.noteCount,
            amount: d.totalValue
          })),
          coins: updatedCollection.coins || 0,
          createdBy: updatedBy
        });
        totalCashEntriesCreated++;
        console.log(`✅ Created auto cash management entry for ₹${collectionTotalCash}`);
      } else {
        console.log(`ℹ️ Cash Management entry already exists for this collection`);
      }
    }
    
    if (totalCashEntriesCreated > 0) {
      console.log(`💰 Total cash entries created: ${totalCashEntriesCreated}`);
    }
  } catch (error) {
    console.error('❌ Error auto-creating cash entries:', error.message);
    warnings.push(`⚠️ Cash management entry creation failed: ${error.message}`);
  }

  // ============================
  // ADD BACK BILL CANCEL ITEMS TO INVENTORY
  // ============================
  // Stock is added back when admin bifurcates collection (after potential editing)
  // Uses boxes.pieces arithmetic for proper stock calculation
  try {
    const allBillCancelItems = [
      ...(updatedCollection.picklistCollection?.billCancelItems || []),
      ...(updatedCollection.counterSalesCollection?.billCancelItems || [])
    ];
    
    console.log('🔴🔴🔴 BILL CANCEL STOCK RESTORATION CHECK (updateCollectionDetails) 🔴🔴🔴');
    console.log('🔴 allBillCancelItems.length:', allBillCancelItems.length);
    console.log('🔴 billCancelStockProcessed:', updatedCollection.billCancelStockProcessed);
    
    // Only process if there are bill cancel items AND stock hasn't been added back yet
    if (allBillCancelItems.length > 0 && !updatedCollection.billCancelStockProcessed) {
      const Product = (await import('../models/Product.js')).default;
      const { addBoxesPieces, extractPackSize } = await import('./stockService.js');
      
      console.log(`📦 Processing ${allBillCancelItems.length} bill cancel items to inventory (boxes.pieces format)...`);
      
      for (const item of allBillCancelItems) {
        // Process all bill cancel items (positive qty = add back, negative qty = remove)
        if (item.productId && item.quantity !== 0) {
          const product = await Product.findById(item.productId);
          if (product) {
            const previousQty = product.quantity || 0;
            const packSize = extractPackSize(product.packSize);
            
            // Use boxes.pieces arithmetic for adding/subtracting stock
            const newQty = addBoxesPieces(previousQty, item.quantity, packSize);
            product.quantity = newQty;
            await product.save();
            
            const action = item.quantity > 0 ? 'Added back' : 'Removed';
            console.log(`  ✅ ${item.productName || item.productCode || product.productCode}: ${action} ${Math.abs(item.quantity)} (Pack: ${packSize}) → ${previousQty} → ${newQty}`);
          }
        }
      }
      
      // Mark as processed so stock isn't added again on future updates
      updatedCollection.billCancelStockProcessed = true;
      await updatedCollection.save();
      console.log(`✅ Bill cancel items restored to inventory (boxes.pieces format). Marked as processed.`);
    } else if (allBillCancelItems.length === 0) {
      console.log('ℹ️ No bill cancel items to process');
    } else {
      console.log('ℹ️ Bill cancel stock already processed');
    }
    
    // ========== COUNTER SALE BILL CANCEL: UPDATE ORDER AMOUNTS & CREDIT LEDGER ==========
    // Process counter sale bill cancellations - update order amounts and credit ledger
    const counterSaleBillCancelItems = updatedCollection.counterSalesCollection?.billCancelItems || [];
    if (counterSaleBillCancelItems.length > 0 && !updatedCollection.counterSaleBillCancelProcessed) {
      console.log(`📋 Processing ${counterSaleBillCancelItems.length} counter sale bill cancel items...`);
      
      const CounterSaleOrder = (await import('../models/CounterSaleOrder.js')).default;
      const CreditLedger = (await import('../models/CreditLedger.js')).default;
      
      // Group cancel items by orderId
      const cancelsByOrder = {};
      for (const item of counterSaleBillCancelItems) {
        if (item.orderId) {
          if (!cancelsByOrder[item.orderId]) {
            cancelsByOrder[item.orderId] = [];
          }
          cancelsByOrder[item.orderId].push(item);
        }
      }
      
      // Process each order's cancellations
      for (const [orderId, items] of Object.entries(cancelsByOrder)) {
        try {
          const order = await CounterSaleOrder.findById(orderId);
          if (!order) {
            console.log(`  ⚠️ Order ${orderId} not found, skipping...`);
            continue;
          }
          
          // Calculate total cancel amount for this order
          const totalCancelAmount = items.reduce((sum, item) => {
            return sum + ((parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0));
          }, 0);
          
          console.log(`  📋 Order ${order.orderNumber}: Cancelling ₹${totalCancelAmount}`);
          
          // Capture ORIGINAL paymentStatus before we modify it
          const originalPaymentStatus = order.paymentStatus;
          const previousAmount = order.totalAmount || 0;
          const newAmount = Math.max(0, previousAmount - totalCancelAmount);
          
          // Update order
          order.totalAmount = newAmount;
          
          // Update paymentStatus based on cancellation + existing payments
          const paidSoFar = (order.paymentDetails || []).reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
          
          // If amount becomes 0, mark as cancelled and fully paid
          if (newAmount === 0) {
            order.status = 'Cancelled';
            order.paymentStatus = 'Paid';
            order.notes = `${order.notes || ''}\n[Auto] Fully cancelled due to bill cancellation on ${new Date().toISOString().split('T')[0]}`;
            console.log(`  🗑️ Order ${order.orderNumber} fully cancelled (amount = 0) → paymentStatus = Paid`);
          } else {
            // Partial cancellation: check if existing payments now cover the reduced total
            if (paidSoFar >= newAmount) {
              order.paymentStatus = 'Paid';
              console.log(`  ✅ Order ${order.orderNumber}: Payments (₹${paidSoFar}) cover reduced total (₹${newAmount}) → paymentStatus = Paid`);
            } else if (paidSoFar > 0) {
              order.paymentStatus = 'Partial';
              console.log(`  🔶 Order ${order.orderNumber}: Partial payments (₹${paidSoFar}) vs reduced total (₹${newAmount}) → paymentStatus = Partial`);
            }
            // else: no payments yet — leave paymentStatus as-is (Credited)
            order.notes = `${order.notes || ''}\n[Auto] Partial cancellation: ₹${totalCancelAmount} on ${new Date().toISOString().split('T')[0]}`;
            console.log(`  ✏️ Order ${order.orderNumber}: Amount reduced from ₹${previousAmount} to ₹${newAmount}`);
          }
          
          await order.save();
          
          // Update Credit Ledger if order was originally on credit
          if (originalPaymentStatus === 'Credited' || originalPaymentStatus === 'Partial') {
            // Create a BILL_CANCELLED entry to reduce credit (use createLedgerEntry so runningBalance is computed correctly)
            try {
              await createLedgerEntry({
                customerId: order.customerId,
                customerName: order.customerName || 'Counter Sale Customer',
                customerType: 'Other', // Counter Sale customers use 'Other' to satisfy validation
                transactionType: 'BILL_CANCELLED',
                amount: -totalCancelAmount, // Negative = reduces outstanding credit
                invoiceNumber: order.orderNumber,
                invoiceDate: updatedCollection.collectionDate || new Date(),
                driverId: updatedCollection.driverId,
                driverName: updatedCollection.driverName,
                source: 'COUNTER_SALE',
                collectionId: updatedCollection._id,
                createdAt: updatedCollection.collectionDate,
                description: `Bill cancellation for order ${order.orderNumber}. Items: ${items.map(i => `${i.productName} x${i.quantity}`).join(', ')}`
              });
              console.log(`  💳 Credit Ledger updated: -₹${totalCancelAmount} for ${order.customerName}`);
            } catch (ledgerError) {
              console.error(`  ⚠️ CreditLedger BILL_CANCELLED failed for order ${order.orderNumber} (non-fatal):`, ledgerError.message);
            }
          }

          // ========== UPDATE CREDIT MANAGEMENT (outstanding balance) ==========
          try {
            const creditManagementService = await import('./creditManagementService.js');
            await creditManagementService.processBillCancellation({
              counterSaleOrderId: orderId,
              orderNumber: order.orderNumber,
              partyType: 'Counter Sale',
              partyId: order.customerId || order.customerPhone,
              partyName: order.customerName,
              cancelledAmount: totalCancelAmount,
              remarks: `Auto bill cancellation from driver settlement. Items: ${items.map(i => `${i.productName} x${i.quantity}`).join(', ')}`
            });
            console.log(`  📊 CreditManagement updated: -₹${totalCancelAmount} outstanding for ${order.customerName}`);
          } catch (cmError) {
            console.error(`  ⚠️ CreditManagement update failed for order ${orderId} (non-fatal):`, cmError.message);
          }
          
        } catch (orderError) {
          console.error(`  ❌ Error processing order ${orderId}:`, orderError.message);
        }
      }
      
      // Mark as processed
      updatedCollection.counterSaleBillCancelProcessed = true;
      await updatedCollection.save();
      console.log(`✅ Counter sale bill cancellations processed.`);
    } else if (counterSaleBillCancelItems.length === 0) {
      console.log('ℹ️ No counter sale bill cancel items to process');
    } else {
      console.log('ℹ️ Counter sale bill cancel already processed');
    }
    
  } catch (error) {
    console.error('❌ Error processing bill cancel stock restoration:', error.message);
    warnings.push(`⚠️ Bill cancel stock restoration failed: ${error.message}`);
  }

  // ============================
  // AUTO-CREATE CREDIT MANAGEMENT TRANSACTIONS
  // ============================
  try {
    let totalCreditTransactionsCreated = 0;
    
    // Batch counter for auto-generated INV-DDMMYY-NNN numbers (prevents collisions within same save)
    const autoInvBatchCounter = new Map();
    
    // Credit given - use updateData (which has processed allocations with new customer IDs)
    const processedCreditAllocations = updateData.creditAllocations || [];
    if (processedCreditAllocations.length > 0) {
      console.log(`💳 Processing ${processedCreditAllocations.length} credit allocations...`);
      
      // Track invoice number usage so we can make each entry unique.
      // When admin types the same number for multiple allocations, we append
      // -001, -002, etc. so the credit ledger treats them as separate invoices.
      const invoiceNumCounter = new Map();
      const usedInvoiceNumbers = new Set();

      // Counter to walk through the preserved invoice list per key (order matters).
      const consumedPreservedKeyCounts = new Map();
      
      for (const allocation of processedCreditAllocations) {
        // Skip if no shopId (customer creation failed)
        if (!allocation.shopId) {
          console.warn(`⚠️ Skipping credit transaction for ${allocation.shopName} - no shopId`);
          continue;
        }
        
        // Create CreditManagement transaction
        await creditManagementService.addCreditTransaction(
          allocation.shopType || 'Retailer',
          allocation.shopId,
          {
            transactionType: 'Credit Given',
            amount: allocation.creditAmount,
            date: updatedCollection.collectionDate,
            collectionId: updatedCollection._id,
            remarks: allocation.remarks || ''
          },
          updatedBy
        );
        
        // Create CreditLedger entry
        try {
          // ── Invoice number resolution (priority order) ─────────────────
          // 1. Re-use the invoice number from a previous save of this same collection
          //    (captured before cleanup above) so unlocking + re-saving never changes
          //    an already-issued invoice number.
          // 2. Use admin-typed value or bill reference (if provided).
          // 3. Auto-generate a new INV-DDMMYY-NNN number.
          let invoiceNum;

          const preserveKey = `${allocation.shopId}|${Number(allocation.creditAmount).toFixed(2)}`;
          const preservedList = preservedCreditGivenInvoices.get(preserveKey) || [];
          const consumed = consumedPreservedKeyCounts.get(preserveKey) || 0;

          if (consumed < preservedList.length) {
            // Re-use the previously issued invoice number.
            invoiceNum = preservedList[consumed];
            const preservedBase = parseInvoiceBaseNumber(invoiceNum);
            const preservedSuffix = parseInvoiceSuffixCount(invoiceNum);
            const currentCount = invoiceNumCounter.get(preservedBase) || 0;
            invoiceNumCounter.set(preservedBase, Math.max(currentCount, preservedSuffix));
            usedInvoiceNumbers.add(invoiceNum);
            consumedPreservedKeyCounts.set(preserveKey, consumed + 1);
            console.log(`♻️ Re-using existing invoice number ${invoiceNum} for ${allocation.shopName} (re-save of unlocked settlement)`);
          } else {
            // New allocation — generate / use admin-typed number.
            let baseInvoiceNum = allocation.invoiceNumber ||
              allocation.billReference?.billNumber || null;
            if (baseInvoiceNum === 'N/A') baseInvoiceNum = null;

            if (!baseInvoiceNum) {
              baseInvoiceNum = await generateAutoInvoiceNumber(autoInvBatchCounter);
              console.log(`🔢 Auto-generated invoice number: ${baseInvoiceNum}`);
            }

            // Make each entry's invoice number unique so they don't merge in the ledger.
            invoiceNum = getUniqueInvoiceNumber(baseInvoiceNum, usedInvoiceNumbers, invoiceNumCounter);
          }
          // ──────────────────────────────────────────────────────────────
          
          await createLedgerEntry({
            customerId: allocation.shopId,
            customerName: allocation.shopName,
            customerType: allocation.shopType || 'Retailer',
            transactionType: 'CREDIT_GIVEN',
            amount: parseFloat(allocation.creditAmount),
            invoiceNumber: invoiceNum,
            invoiceDate: updatedCollection.collectionDate,
            managerName: allocation.mgr || '',
            source: 'COLLECTION_BIFURCATION',
            collectionId: updatedCollection._id,
            driverId: updatedCollection.driverId,
            description: `Credit given - ${allocation.remarks || 'Collection bifurcation'}`,
            createdBy: updatedBy,
            createdAt: updatedCollection.collectionDate
          });
          console.log(`✅ Created ledger entry for credit given: ${allocation.shopName} - ₹${allocation.creditAmount} (Invoice: ${invoiceNum})`);
        } catch (ledgerError) {
          console.error(`❌ Failed to create ledger entry for ${allocation.shopName}:`, ledgerError.message);
        }
        
        totalCreditTransactionsCreated++;
      }
    }
    
    // Credit received (payments) - use updateData
    const processedCreditReceivedAllocations = updateData.creditReceivedAllocations || [];

    // Count-aware dedupe baseline for idempotent re-submit handling.
    // Key idea:
    // - If this save payload has N identical allocation rows, we must allow N rows.
    // - If previous submits already created K rows for the same key in this collection,
    //   only (N - K) new rows should be created.
    const buildCreditReceivedKey = (source, invoiceNumber, paymentMode, amount, chequeNumber = '') => {
      const normalizedAmount = Number(amount || 0).toFixed(2);
      const normalizedCheque = paymentMode === 'CHEQUE' ? (chequeNumber || '') : '';
      return [
        source,
        updatedCollection._id?.toString() || '',
        invoiceNumber || '',
        paymentMode || '',
        normalizedAmount,
        normalizedCheque
      ].join('|');
    };

    const existingCreditReceivedEntries = await CreditLedger.find({
      collectionId: updatedCollection._id,
      transactionType: 'CREDIT_RECEIVED',
      source: { $in: ['COUNTER_SALE_BIFURCATION', 'COLLECTION_BIFURCATION'] }
    })
      .select('source invoiceNumber paymentMode amount chequeNumber')
      .lean();

    const existingCreditReceivedKeyCounts = new Map();
    existingCreditReceivedEntries.forEach((entry) => {
      const key = buildCreditReceivedKey(
        entry.source,
        entry.invoiceNumber,
        entry.paymentMode,
        entry.amount,
        entry.chequeNumber
      );
      existingCreditReceivedKeyCounts.set(key, (existingCreditReceivedKeyCounts.get(key) || 0) + 1);
    });

    const consumedExistingCreditReceivedKeyCounts = new Map();

    if (processedCreditReceivedAllocations.length > 0) {
      console.log(`💵 Processing ${processedCreditReceivedAllocations.length} credit received allocations...`);
      for (const allocation of processedCreditReceivedAllocations) {
        const totalPayment = (allocation.cashAmount || 0) + (allocation.chequeAmount || 0);
        if (totalPayment <= 0) continue;

        // Check if this is a Counter Sales bill allocation
        const isCounterSale = allocation.billReference?.type === 'Counter' || 
                              allocation.billReference?.section === 'counterSales';
        
        // For counter sales: try to update the CounterSaleOrder directly.
        // billReference.counterSaleOrderId is the authoritative order ID.
        // allocation.shopId is the Wholesaler/Retailer ID — NOT the order ID.
        let processedAsCounterSale = false;
        if (isCounterSale) {
          try {
            const counterSaleOrderId = allocation.billReference?.counterSaleOrderId ||
                                       allocation.counterSaleOrderId;
            const counterOrder = counterSaleOrderId
              ? await CounterSaleOrder.findById(counterSaleOrderId).populate('customerId')
              : null;
            
            if (!counterOrder) {
              console.warn(`⚠️ Counter Sale Order not found for ID: ${counterSaleOrderId} — will process as regular credit received.`);
            } else {
              const customer = counterOrder.customerId;
              let customerType = counterOrder.customerType || 'Retailer';
              
              let actualCustomerId = null;
              let actualCustomerName = counterOrder.customerName;
              if (customer) {
                if (customer.originalCustomerId) {
                  actualCustomerId = customer.originalCustomerId;
                } else {
                  const Model = customerType === 'Wholesaler' ? Wholesaler : Retailer;
                  const linkedCustomer = await Model.findOne({ counterSaleCustomerId: customer._id });
                  if (linkedCustomer) {
                    actualCustomerId = linkedCustomer._id;
                    actualCustomerName = linkedCustomer.shopName || linkedCustomer.businessName || actualCustomerName;
                  }
                }
              }
              if (!actualCustomerId && customer) {
                actualCustomerId = customer._id;
                customerType = 'Other';
              }

              console.log(`📦 Processing Counter Sale Credit Received: ${counterOrder.orderNumber}`);

              if (!counterOrder.paymentDetails) counterOrder.paymentDetails = [];
              counterOrder.paymentDetails.push({
                paymentType: allocation.chequeAmount > 0 ? 'Cheque' : 'Cash',
                amount: totalPayment,
                chequeNumber: allocation.chequeNumber,
                chequeDate: allocation.chequeDate,
                bankName: allocation.bankName,
                paidAt: new Date(),
                paidBy: updatedBy
              });
              const totalPaidForOrder = counterOrder.paymentDetails.reduce((sum, p) => sum + (p.amount || 0), 0);
              if (totalPaidForOrder >= counterOrder.totalAmount) counterOrder.paymentStatus = 'Paid';
              else if (totalPaidForOrder > 0) counterOrder.paymentStatus = 'Partial';
              await counterOrder.save();
              console.log(`✅ Updated Counter Sale Order ${counterOrder.orderNumber}: Paid ₹${totalPaidForOrder}/${counterOrder.totalAmount}`);

              if (actualCustomerId) {
                await creditManagementService.addCreditTransaction(
                  customerType, actualCustomerId,
                  {
                    transactionType: 'Payment Received', amount: totalPayment,
                    date: updatedCollection.collectionDate, collectionId: updatedCollection._id,
                    paymentMethod: allocation.chequeAmount > 0 ? 'Cheque' : 'Cash',
                    remarks: `Counter Sale Credit Received: ${counterOrder.orderNumber} - Cash ₹${allocation.cashAmount || 0}, Cheque ₹${allocation.chequeAmount || 0}`
                  }, updatedBy
                );
                try {
                  const paymentMode = allocation.chequeAmount > 0 ? 'CHEQUE' : 'CASH';
                  const ledgerAmount = -parseFloat(totalPayment);
                  const dedupKey = buildCreditReceivedKey(
                    'COUNTER_SALE_BIFURCATION',
                    counterOrder.orderNumber,
                    paymentMode,
                    ledgerAmount,
                    allocation.chequeNumber
                  );
                  const existingCount = existingCreditReceivedKeyCounts.get(dedupKey) || 0;
                  const consumedCount = consumedExistingCreditReceivedKeyCounts.get(dedupKey) || 0;

                  // Count-aware idempotency: skip only against pre-existing rows from previous submit(s).
                  if (consumedCount < existingCount) {
                    consumedExistingCreditReceivedKeyCounts.set(dedupKey, consumedCount + 1);
                    console.warn(`⚠️ Skipping duplicate COUNTER_SALE_BIFURCATION CREDIT_RECEIVED for ${counterOrder.orderNumber} (${paymentMode}) — identical entry already exists in this collection`);
                  } else {
                    await createLedgerEntry({
                      customerId: actualCustomerId, customerName: actualCustomerName, customerType,
                      transactionType: 'CREDIT_RECEIVED', amount: -parseFloat(totalPayment),
                      invoiceNumber: counterOrder.orderNumber, invoiceDate: counterOrder.createdAt,
                      paymentMode,
                      chequeNumber: allocation.chequeNumber, chequeDate: allocation.chequeDate, bankName: allocation.bankName,
                      managerName: allocation.mgr || '',
                      source: 'COUNTER_SALE_BIFURCATION', collectionId: updatedCollection._id,
                      driverId: updatedCollection.driverId,
                      description: `Counter Sale Credit Received - ${counterOrder.orderNumber}`, createdBy: updatedBy,
                      createdAt: updatedCollection.collectionDate
                    });
                    consumedExistingCreditReceivedKeyCounts.set(dedupKey, consumedCount + 1);
                  }
                } catch (ledgerError) {
                  console.error(`❌ Failed to create CreditLedger for ${counterOrder.orderNumber}:`, ledgerError.message);
                }
              }
              processedAsCounterSale = true;
              totalCreditTransactionsCreated++;
            }
          } catch (counterError) {
            console.error(`❌ Error processing Counter Sale credit received:`, counterError.message);
          }
        }

        if (!processedAsCounterSale) {
          // ========== REGULAR RETAILER/WHOLESALER CREDIT RECEIVED ==========
          // Also runs when isCounterSale=true but order was not found (fallback)
          if (!allocation.shopId) {
            console.warn(`⚠️ Skipping credit received for ${allocation.shopName} - no shopId`);
            continue;
          }

          // Safety: if shopId is actually a CounterSaleOrder ID (not a customer), resolve to correct customer
          let resolvedShopId = allocation.shopId;
          const possibleOrder = await CounterSaleOrder.findById(resolvedShopId).select('customerId customerName').lean();
          if (possibleOrder && possibleOrder.customerId) {
            // shopId was an order ID — resolve to the order's customer
            const csCustomer = await CounterSaleCustomer.findById(possibleOrder.customerId).select('originalCustomerId').lean();
            resolvedShopId = csCustomer?.originalCustomerId?.toString() || possibleOrder.customerId.toString();
            console.warn(`⚠️ allocation.shopId was a CounterSaleOrder ID (${allocation.shopId}), resolved to customer ${resolvedShopId}`);
          }
          
          // Create CreditManagement transaction
          await creditManagementService.addCreditTransaction(
            allocation.shopType || 'Retailer',
            allocation.shopId,
            {
              transactionType: 'Payment Received',
              amount: totalPayment,
              date: updatedCollection.collectionDate,
              collectionId: updatedCollection._id,
              paymentMethod: allocation.chequeAmount > 0 ? 'Cheque' : 'Cash',
              remarks: `Credit recovered: Cash ₹${allocation.cashAmount || 0}, Cheque ₹${allocation.chequeAmount || 0}${allocation.remarks ? ' - ' + allocation.remarks : ''}`
            },
            updatedBy
          );
          
          // Create CreditLedger entry
          try {
            // Use invoiceNumber if provided, or get from billReference, or auto-generate
            // NOTE: Treat 'N/A' as blank — see credit given path for details.
            let invoiceNum = allocation.invoiceNumber || allocation.billReference?.billNumber || null;
            if (invoiceNum === 'N/A') invoiceNum = null;
            if (!invoiceNum) {
              invoiceNum = await generateAutoInvoiceNumber(autoInvBatchCounter);
              console.log(`🔢 Auto-generated invoice number for credit received: ${invoiceNum}`);
            }

            // VALIDATION: Check if payment amount exceeds the invoice's balance
            if (invoiceNum) {
              const invoiceBalance = await CreditLedger.aggregate([
                { $match: { invoiceNumber: invoiceNum } },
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
                    }
                  }
                }
              ]);

              if (invoiceBalance.length > 0) {
                const balance = invoiceBalance[0];
                const paid = balance.totalReceived - balance.bounceReversals;
                const remaining = Math.max(0, balance.totalGiven - paid);
                
                if (totalPayment > remaining + 0.01) {
                  console.warn(`⚠️ OVERPAYMENT DETECTED: Attempting to allocate ₹${totalPayment} to invoice ${invoiceNum} but only ₹${remaining} is due (already paid: ₹${paid}/${balance.totalGiven})`);
                  console.warn(`⚠️ This allocation will create an overpayment of ₹${(totalPayment - remaining).toFixed(2)}`);
                }
              }
            }

            // ── Dedup guard: skip if a CREDIT_RECEIVED entry from a counter-sale source already
            //    exists for this invoice — prevents double-counting when a counter-sale credit
            //    was already recorded via COUNTER_SALE_BIFURCATION / COUNTER_SALE_PAYMENT.
            const counterSaleEntry = invoiceNum ? await CreditLedger.findOne({
              invoiceNumber: invoiceNum,
              transactionType: 'CREDIT_RECEIVED',
              source: { $in: ['COUNTER_SALE_BIFURCATION', 'COUNTER_SALE_PAYMENT'] }
            }) : null;
            if (counterSaleEntry) {
              console.warn(`⚠️ Skipping COLLECTION_BIFURCATION CREDIT_RECEIVED for invoice ${invoiceNum} (${allocation.shopName}) — already recorded as ${counterSaleEntry.source}`);
            } else {
              // Also skip if an identical entry (same collectionId + invoiceNumber) already exists
              // (handles re-submission after unlock)
              const paymentMode = allocation.chequeAmount > 0 ? 'CHEQUE' : 'CASH';
              const ledgerAmount = -parseFloat(totalPayment);
              const dedupKey = invoiceNum
                ? buildCreditReceivedKey('COLLECTION_BIFURCATION', invoiceNum, paymentMode, ledgerAmount, allocation.chequeNumber)
                : null;
              const existingCount = dedupKey ? (existingCreditReceivedKeyCounts.get(dedupKey) || 0) : 0;
              const consumedCount = dedupKey ? (consumedExistingCreditReceivedKeyCounts.get(dedupKey) || 0) : 0;

              if (dedupKey && consumedCount < existingCount) {
                consumedExistingCreditReceivedKeyCounts.set(dedupKey, consumedCount + 1);
                console.warn(`⚠️ Skipping duplicate COLLECTION_BIFURCATION CREDIT_RECEIVED for invoice ${invoiceNum} (${paymentMode}) collectionId ${updatedCollection._id} — identical entry already recorded`);
              } else {
                await createLedgerEntry({
                  customerId: resolvedShopId,
                  customerName: allocation.shopName,
                  customerType: allocation.shopType || 'Retailer',
                  transactionType: 'CREDIT_RECEIVED',
                  amount: -parseFloat(totalPayment), // Negative = payment received
                  invoiceNumber: invoiceNum,
                  paymentMode,
                  chequeNumber: allocation.chequeNumber,
                  chequeDate: allocation.chequeDate,
                  bankName: allocation.bankName,
                  managerName: allocation.mgr || '',
                  source: 'COLLECTION_BIFURCATION',
                  collectionId: updatedCollection._id,
                  driverId: updatedCollection.driverId,
                  description: `Credit recovered: Cash ₹${allocation.cashAmount || 0}, Cheque ₹${allocation.chequeAmount || 0}`,
                  createdBy: updatedBy,
                  createdAt: updatedCollection.collectionDate
                });
                if (dedupKey) {
                  consumedExistingCreditReceivedKeyCounts.set(dedupKey, consumedCount + 1);
                }
                console.log(`✅ Created ledger entry for credit received: ${allocation.shopName} - ₹${totalPayment}${invoiceNum ? ' (Invoice: ' + invoiceNum + ')' : ''}`);
              }
            }
          } catch (ledgerError) {
            console.error(`❌ Failed to create ledger entry for ${allocation.shopName}:`, ledgerError.message);
          }
          
          totalCreditTransactionsCreated++;
        }
      }
    }
    
    // Bounce received (payments from bounced cheques) - use updateData
    const processedBounceReceivedAllocations = updateData.bounceReceivedAllocations || [];
    if (processedBounceReceivedAllocations.length > 0) {
      console.log(`🔄 Processing ${processedBounceReceivedAllocations.length} bounce received allocations...`);
      for (const allocation of processedBounceReceivedAllocations) {
        const totalPayment = (allocation.cashAmount || 0) + (allocation.chequeAmount || 0);
        if (totalPayment <= 0) continue;

        // Check if this is a Counter Sales bill allocation
        const isCounterSale = allocation.billReference?.type === 'Counter' || 
                              allocation.billReference?.section === 'counterSales';
        
        if (isCounterSale) {
          // ========== COUNTER SALES BOUNCE RECEIVED ==========
          try {
            // The shopId is actually the CounterSaleOrder ID
            const counterSaleOrderId = allocation.shopId || allocation.counterSaleOrderId;
            const counterOrder = await CounterSaleOrder.findById(counterSaleOrderId).populate('customerId');
            
            if (!counterOrder) {
              console.warn(`⚠️ Counter Sale Order not found: ${counterSaleOrderId}`);
              continue;
            }

            // Get customer details
            const customer = counterOrder.customerId;
            let customerType = counterOrder.customerType || 'Retailer';
            
            // Get actual Retailer/Wholesaler ID from CounterSaleCustomer
            let actualCustomerId = null;
            let actualCustomerName = counterOrder.customerName;
            if (customer) {
              if (customer.originalCustomerId) {
                actualCustomerId = customer.originalCustomerId;
              } else {
                // Try to find linked Retailer/Wholesaler
                const Model = customerType === 'Wholesaler' ? Wholesaler : Retailer;
                const linkedCustomer = await Model.findOne({ counterSaleCustomerId: customer._id });
                if (linkedCustomer) {
                  actualCustomerId = linkedCustomer._id;
                  actualCustomerName = linkedCustomer.shopName || linkedCustomer.businessName || actualCustomerName;
                }
              }
            }
            
            // Fallback: Use CounterSaleCustomer ID with 'Other' type if no linked customer found
            if (!actualCustomerId && customer) {
              actualCustomerId = customer._id;
              customerType = 'Other'; // Use 'Other' for standalone counter sale customers
              console.log(`   Using CounterSaleCustomer as fallback: ${customer._id}`);
            }

            console.log(`📦 Processing Counter Sale Bounce Received: ${counterOrder.orderNumber}`);
            console.log(`   Customer: ${counterOrder.customerName}, Type: ${customerType}`);
            console.log(`   Payment: Cash ₹${allocation.cashAmount || 0}, Cheque ₹${allocation.chequeAmount || 0}`);

            // 1. Update CounterSaleOrder payment details
            if (!counterOrder.paymentDetails) {
              counterOrder.paymentDetails = [];
            }
            counterOrder.paymentDetails.push({
              paymentType: allocation.chequeAmount > 0 ? 'Cheque' : 'Cash',
              amount: totalPayment,
              chequeNumber: allocation.chequeNumber,
              chequeDate: allocation.chequeDate,
              bankName: allocation.bankName,
              paidAt: new Date(),
              paidBy: updatedBy
            });

            // Calculate total paid for this order
            const totalPaidForOrder = counterOrder.paymentDetails.reduce((sum, p) => sum + (p.amount || 0), 0);
            
            // Update payment status
            if (totalPaidForOrder >= counterOrder.totalAmount) {
              counterOrder.paymentStatus = 'Paid';
            } else if (totalPaidForOrder > 0) {
              counterOrder.paymentStatus = 'Partial';
            }

            await counterOrder.save();
            console.log(`✅ Updated Counter Sale Order ${counterOrder.orderNumber}: Paid ₹${totalPaidForOrder}/${counterOrder.totalAmount}`);

            // 2. Update CreditManagement for the customer
            if (actualCustomerId) {
              await creditManagementService.addCreditTransaction(
                customerType,
                actualCustomerId,
                {
                  transactionType: 'Payment Received',
                  amount: totalPayment,
                  date: updatedCollection.collectionDate,
                  collectionId: updatedCollection._id,
                  paymentMethod: allocation.chequeAmount > 0 ? 'Cheque' : 'Cash',
                  remarks: `Counter Sale Bounce Recovery: ${counterOrder.orderNumber} - Cash ₹${allocation.cashAmount || 0}, Cheque ₹${allocation.chequeAmount || 0}`
                },
                updatedBy
              );
              console.log(`✅ Updated CreditManagement for ${counterOrder.customerName}`);
            }

            // 3. Create CreditLedger entry
            if (!actualCustomerId) {
              console.warn(`⚠️ Cannot create CreditLedger entry for bounce recovery ${counterOrder.orderNumber} - no customer ID found`);
            } else {
              try {
                await createLedgerEntry({
                  customerId: actualCustomerId,
                  customerName: actualCustomerName,
                  customerType: customerType,
                  transactionType: 'CREDIT_RECEIVED',
                  amount: -parseFloat(totalPayment), // Negative = payment received
                  invoiceNumber: counterOrder.orderNumber,
                  invoiceDate: counterOrder.createdAt,
                  paymentMode: allocation.chequeAmount > 0 ? 'CHEQUE' : 'CASH',
                  chequeNumber: allocation.chequeNumber,
                  chequeDate: allocation.chequeDate,
                  bankName: allocation.bankName,
                  source: 'COUNTER_SALE_BOUNCE_RECOVERY',
                  collectionId: updatedCollection._id,
                  driverId: updatedCollection.driverId,
                  description: `Counter Sale Bounce Recovery - ${counterOrder.orderNumber}`,
                  createdBy: updatedBy,
                  createdAt: updatedCollection.collectionDate
                });
                console.log(`✅ Created Credit Ledger entry for bounce recovery: ${counterOrder.orderNumber} (Customer: ${actualCustomerId}, Type: ${customerType})`);
              } catch (ledgerError) {
                console.error(`❌ Failed to create CreditLedger for bounce recovery ${counterOrder.orderNumber}:`, ledgerError.message);
              }
            }

            totalCreditTransactionsCreated++;
          } catch (counterError) {
            console.error(`❌ Error processing Counter Sale bounce received:`, counterError.message);
          }
        } else {
          // ========== REGULAR RETAILER/WHOLESALER BOUNCE RECEIVED ==========
          // Skip if no shopId (customer creation failed)
          if (!allocation.shopId) {
            console.warn(`⚠️ Skipping bounce received transaction for ${allocation.shopName} - no shopId`);
            continue;
          }

          // Safety: resolve order ID to customer ID if needed
          let resolvedBounceShopId = allocation.shopId;
          const possibleBounceOrder = await CounterSaleOrder.findById(resolvedBounceShopId).select('customerId').lean();
          if (possibleBounceOrder && possibleBounceOrder.customerId) {
            const bcsCustomer = await CounterSaleCustomer.findById(possibleBounceOrder.customerId).select('originalCustomerId').lean();
            resolvedBounceShopId = bcsCustomer?.originalCustomerId?.toString() || possibleBounceOrder.customerId.toString();
            console.warn(`⚠️ bounce allocation.shopId was a CounterSaleOrder ID (${allocation.shopId}), resolved to customer ${resolvedBounceShopId}`);
          }
          
          // Create CreditManagement transaction
          await creditManagementService.addCreditTransaction(
            allocation.shopType || 'Retailer',
            resolvedBounceShopId,
            {
              transactionType: 'Payment Received',
              amount: totalPayment,
              date: updatedCollection.collectionDate,
              collectionId: updatedCollection._id,
              paymentMethod: allocation.chequeAmount > 0 ? 'Cheque' : 'Cash',
              remarks: `Bounce recovery: Cash ₹${allocation.cashAmount || 0}, Cheque ₹${allocation.chequeAmount || 0}${allocation.remarks ? ' - ' + allocation.remarks : ''}`
            },
            updatedBy
          );
          
          // Create CreditLedger entry
          try {
            // Use invoiceNumber if provided, or get from billReference
            // NOTE: Treat 'N/A' as empty — see credit given path for details.
            let invoiceNum = allocation.invoiceNumber || allocation.billReference?.billNumber || null;
            if (invoiceNum === 'N/A') invoiceNum = null;
            
            await createLedgerEntry({
              customerId: resolvedBounceShopId,
              customerName: allocation.shopName,
              customerType: allocation.shopType || 'Retailer',
              transactionType: 'CREDIT_RECEIVED',
              amount: -parseFloat(totalPayment), // Negative = payment received
              invoiceNumber: invoiceNum,
              paymentMode: allocation.chequeAmount > 0 ? 'CHEQUE' : 'CASH',
              chequeNumber: allocation.chequeNumber,
              chequeDate: allocation.chequeDate,
              bankName: allocation.bankName,
              managerName: allocation.mgr || '',
              source: 'COLLECTION_BIFURCATION',
              collectionId: updatedCollection._id,
              driverId: updatedCollection.driverId,
              description: `Bounce recovery: Cash ₹${allocation.cashAmount || 0}, Cheque ₹${allocation.chequeAmount || 0}`,
              createdBy: updatedBy,
              createdAt: updatedCollection.collectionDate
            });
            console.log(`✅ Created ledger entry for bounce recovery: ${allocation.shopName} - ₹${totalPayment}${invoiceNum ? ' (Invoice: ' + invoiceNum + ')' : ''}`);
          } catch (ledgerError) {
            console.error(`❌ Failed to create ledger entry for ${allocation.shopName}:`, ledgerError.message);
          }
          
          totalCreditTransactionsCreated++;
        }
      }
    }
    
    if (totalCreditTransactionsCreated > 0) {
      console.log(`✅ Created ${totalCreditTransactionsCreated} credit transactions`);
    }
  } catch (error) {
    console.error('❌ Error auto-creating credit transactions:', error.message);
    warnings.push(`⚠️ Credit management transaction creation failed: ${error.message}`);
  }

  // ============================
  // AUTO-PROCESS BILL CANCELLED ALLOCATIONS (Counter Sales)
  // ============================
  console.log('🚫🚫🚫 ENTERING BILL CANCEL SECTION 🚫🚫🚫');
  console.log('🚫 details.billCancelledAllocations:', details.billCancelledAllocations);
  
  try {
    const billCancelledAllocations = details.billCancelledAllocations || [];
    console.log(`🚫 [BILLCANCEL DEBUG] Incoming billCancelledAllocations:`, JSON.stringify(billCancelledAllocations, null, 2));
    
    if (billCancelledAllocations.length > 0) {
      console.log(`🚫 Processing ${billCancelledAllocations.length} bill cancelled allocations...`);
      let totalBillCancelProcessed = 0;
      
      for (const allocation of billCancelledAllocations) {
        try {
          console.log(`🚫 [BILLCANCEL DEBUG] Processing allocation:`, JSON.stringify(allocation, null, 2));
          
          const cancelledAmount = parseFloat(allocation.cancelledAmount || 0);
          if (cancelledAmount <= 0) {
            console.log(`🚫 [BILLCANCEL DEBUG] Skipping - cancelledAmount is ${cancelledAmount}`);
            continue;
          }

          // Find the Counter Sale Order
          const counterSaleOrderId = allocation.counterSaleOrderId;
          console.log(`🚫 [BILLCANCEL DEBUG] Looking for counterSaleOrderId: ${counterSaleOrderId}`);
          
          if (!counterSaleOrderId) {
            console.warn(`⚠️ [BILLCANCEL DEBUG] No counterSaleOrderId provided for ${allocation.orderNumber}`);
            continue;
          }
          
          // Handle string-to-ObjectId conversion if needed
          let orderId = counterSaleOrderId;
          if (typeof counterSaleOrderId === 'string' && counterSaleOrderId.length === 24) {
            try {
              orderId = new mongoose.Types.ObjectId(counterSaleOrderId);
              console.log(`🚫 [BILLCANCEL DEBUG] Converted string to ObjectId: ${orderId}`);
            } catch (e) {
              console.warn(`⚠️ [BILLCANCEL DEBUG] Failed to convert to ObjectId: ${counterSaleOrderId}`, e.message);
            }
          }
          
          const counterOrder = await CounterSaleOrder.findById(orderId).populate('customerId');
          
          if (!counterOrder) {
            console.warn(`⚠️ Counter Sale Order not found: ${counterSaleOrderId || allocation.orderNumber}`);
            // Skip ledger entry creation if order not found - we don't have a valid customer ID
            totalBillCancelProcessed++;
            continue;
          }

          // Get customer details
          const customer = counterOrder.customerId;
          let customerType = counterOrder.customerType || 'Retailer';
          
          // Get actual Retailer/Wholesaler ID from CounterSaleCustomer
          let actualCustomerId = null;
          let actualCustomerName = counterOrder.customerName;
          if (customer) {
            if (customer.originalCustomerId) {
              actualCustomerId = customer.originalCustomerId;
            } else {
              // Try to find linked Retailer/Wholesaler
              const Model = customerType === 'Wholesaler' ? Wholesaler : Retailer;
              const linkedCustomer = await Model.findOne({ counterSaleCustomerId: customer._id });
              if (linkedCustomer) {
                actualCustomerId = linkedCustomer._id;
                actualCustomerName = linkedCustomer.shopName || linkedCustomer.businessName || actualCustomerName;
              }
            }
          }
          
          // Fallback: Use CounterSaleCustomer ID with 'Other' type if no linked customer found
          if (!actualCustomerId && customer) {
            actualCustomerId = customer._id;
            customerType = 'Other'; // Use 'Other' for standalone counter sale customers
            console.log(`   Using CounterSaleCustomer as fallback: ${customer._id}`);
          }

          console.log(`🚫 Processing Bill Cancellation: ${counterOrder.orderNumber}`);
          console.log(`   Customer: ${counterOrder.customerName}, Type: ${customerType}`);
          console.log(`   Cancel Amount: ₹${cancelledAmount}`);

          // NOTE: Do NOT push cancelledAmount to paymentDetails and do NOT change paymentStatus here.
          // The order's totalAmount already reflects the cancelled item (grand total from the bill).
          // Adding the cancel amount as a "payment" would double-count it and falsely mark the order as Paid.
          // CreditLedger and CreditManagement entries below handle the balance adjustment.
          console.log(`📋 Bill cancellation for ${counterOrder.orderNumber}: ₹${cancelledAmount} — NOT adding to paymentDetails (already reflected in order totalAmount ₹${counterOrder.totalAmount})`);

          // 2. Update CreditManagement for the customer (deduct from outstanding)
          if (actualCustomerId) {
            await creditManagementService.addCreditTransaction(
              customerType,
              actualCustomerId,
              {
                transactionType: 'bill_cancelled',
                amount: cancelledAmount,
                date: updatedCollection.collectionDate,
                collectionId: updatedCollection._id,
                paymentMethod: 'Adjustment',
                remarks: `Bill Cancelled: ${counterOrder.orderNumber} - ₹${cancelledAmount}`
              },
              updatedBy
            );
            console.log(`✅ Updated CreditManagement for ${counterOrder.customerName} - deducted ₹${cancelledAmount}`);
          }

          // 3. Create CreditLedger entry for bill cancellation
          if (!actualCustomerId) {
            console.warn(`⚠️ Cannot create CreditLedger entry for bill cancellation ${counterOrder.orderNumber} - no customer ID found`);
          } else {
            try {
              await createLedgerEntry({
                customerId: actualCustomerId,
                customerName: actualCustomerName,
                customerType: customerType,
                transactionType: 'BILL_CANCELLED',
                amount: -cancelledAmount, // Negative = reduces outstanding
                invoiceNumber: counterOrder.orderNumber,
                invoiceDate: counterOrder.createdAt,
                source: 'COUNTER_SALE_BILL_CANCEL',
                collectionId: updatedCollection._id,
                driverId: updatedCollection.driverId,
                description: `Bill Cancelled - ${counterOrder.orderNumber} - ${allocation.remarks || 'Partial cancellation'}`,
                createdBy: updatedBy,
                createdAt: updatedCollection.collectionDate
              });
              console.log(`✅ Created Credit Ledger entry for bill cancellation: ${counterOrder.orderNumber} (Customer: ${actualCustomerId}, Type: ${customerType})`);
            } catch (ledgerError) {
              console.error(`❌ Failed to create CreditLedger for bill cancellation ${counterOrder.orderNumber}:`, ledgerError.message);
            }
          }
          
          totalBillCancelProcessed++;
        } catch (billCancelError) {
          console.error(`❌ Failed to process bill cancellation for ${allocation.orderNumber}:`, billCancelError.message);
        }
      }
      
      console.log(`✅ Processed ${totalBillCancelProcessed} bill cancellations`);
    }
  } catch (error) {
    console.error('❌ Error processing bill cancelled allocations:', error.message);
  }

  // ============================
  // AUTO-CREATE DAILY EXPENSE RECORDS
  // ============================
  try {
    // DEBUG: Log the full commonCollection to see what's available
    console.log('🔍 [EXPENSE DEBUG] commonCollection:', JSON.stringify(updatedCollection.commonCollection, null, 2));
    
    // NEW: Check for multiple expenses array (from driver app V2)
    const driverExpenses = updatedCollection.commonCollection?.expenses || [];
    const legacyExpenseAmount = updatedCollection.commonCollection?.dailyExpenseAmount || 0;
    
    console.log('🔍 [EXPENSE DEBUG] Driver expenses array length:', driverExpenses.length);
    console.log('🔍 [EXPENSE DEBUG] Legacy expense amount:', legacyExpenseAmount);
    
    if (driverExpenses.length > 0) {
      // NEW FORMAT: Create expense for each item in expenses array
      console.log(`💵 Creating ${driverExpenses.length} expense records from driver expenses...`);
      console.log('🔍 [EXPENSE DEBUG] Expenses to create:', JSON.stringify(driverExpenses, null, 2));
      
      let totalCreated = 0;
      for (const expense of driverExpenses) {
        console.log(`🔍 [EXPENSE DEBUG] Processing expense:`, { category: expense.category, amount: expense.amount, description: expense.description });
        
        // Check if expense already exists to avoid duplicates
        const existingExpense = await Expense.findOne({
          amount: expense.amount,
          category: expense.category,
          date: updatedCollection.collectionDate,
          'remarks': { $regex: updatedCollection._id.toString() }
        });
        
        if (existingExpense) {
          console.log(`⚠️ [EXPENSE DEBUG] Expense already exists, skipping:`, expense.category, expense.amount);
        } else {
          console.log(`✅ [EXPENSE DEBUG] Creating expense:`, expense.category, expense.amount);
          const createdExpense = await Expense.create({
            category: expense.category,
            description: expense.description || `${expense.category} expense from driver collection`,
            amount: parseFloat(expense.amount),
            date: updatedCollection.collectionDate || new Date(),
            paymentMode: 'Cash',
            paidTo: updatedCollection.driverId?.name || 'Driver',
            status: 'Pending',
            remarks: `Auto-created from cash collection bifurcation. Collection ID: ${updatedCollection._id}`,
            createdBy: updatedCollection.driverId?._id || updatedCollection.driverId || updatedBy
          });
          console.log(`✅ [EXPENSE DEBUG] Expense created with ID:`, createdExpense._id);
          totalCreated++;
        }
      }
      
      console.log(`✅ ${totalCreated} expense records created successfully from driver expenses`);
    } else if (legacyExpenseAmount > 0) {
      // LEGACY FORMAT: Single dailyExpenseAmount field
      console.log(`💵 Creating single expense record (legacy format): ₹${legacyExpenseAmount}`);
      
      // Check if expense already exists to avoid duplicates
      const existingExpense = await Expense.findOne({
        amount: legacyExpenseAmount,
        date: updatedCollection.collectionDate,
        'remarks': { $regex: updatedCollection._id.toString() }
      });
      
      if (!existingExpense) {
        const createdExpense = await Expense.create({
          category: 'Petty Cash',
          description: `Daily expense from driver collection - ${updatedCollection.driverId?.name || 'Unknown Driver'}`,
          amount: parseFloat(legacyExpenseAmount),
          date: updatedCollection.collectionDate || new Date(),
          paymentMode: 'Cash',
          paidTo: updatedCollection.driverId?.name || 'Driver',
          status: 'Pending',
          remarks: `Auto-created from cash collection bifurcation. Collection ID: ${updatedCollection._id}`,
          createdBy: updatedCollection.driverId?._id || updatedCollection.driverId || updatedBy
        });
        
        console.log(`✅ Daily expense record created successfully (legacy format) with ID:`, createdExpense._id);
      } else {
        console.log(`ℹ️ Expense already exists, skipping creation (legacy format)`);
      }
    } else {
      console.log(`ℹ️ No expenses to create - expenses array empty and dailyExpenseAmount is 0`);
    }
  } catch (error) {
    console.error('❌ Error auto-creating daily expense:', error.message);
    console.error('❌ Error stack:', error.stack);
    warnings.push(`⚠️ Daily expense creation failed: ${error.message}`);
  }

  // ============================
  // RGB CALCULATION + TRACKING + CRT STOCK (Deferred from driver submit)
  // These are now computed ONLY when admin saves settlement, so any edits
  // to denominations/amounts are reflected in the final calculation.
  // ============================
  try {
    // We need the DriverLoad to compute RGB — always fetch fresh with pickList data
    const driverLoadId = updatedCollection.driverLoadId?._id || updatedCollection.driverLoadId;
    const driverLoad = driverLoadId
      ? await DriverLoad.findById(driverLoadId)
          .populate('pickListId', 'loadoutNo')
          .lean()
      : null;

    if (driverLoad) {
      // --- 1. Compute rgbCalculation ---
      let rgbTotalSellQty = driverLoad.pickListTotals?.rgbTotalSellQty || 0;
      let rgbTotalLoQtySave = driverLoad.pickListTotals?.rgbTotalLoQty || 0;

      if (rgbTotalSellQty === 0 && driverLoad.pickListItems && driverLoad.pickListItems.length > 0) {
        const rgbItems = driverLoad.pickListItems.filter(item => {
          const cat1 = (item.category1 || '').toUpperCase();
          const cat2 = (item.category2 || '').toUpperCase();
          return cat1.includes('RGB') || cat2.includes('RGB') || item.isRgb === true;
        });
        const totalSellPieces = rgbItems.reduce((sum, item) => sum + boxesPiecesToTotalPieces(item.sellQty || 0, 24), 0);
        const rgbItemsTotal = totalPiecesToBoxesPieces(totalSellPieces, 24);
        if (rgbItemsTotal > 0) {
          rgbTotalSellQty = rgbItemsTotal;
          const totalLoadPieces = rgbItems.reduce((sum, item) => sum + boxesPiecesToTotalPieces(item.loQty || 0, 24), 0);
          rgbTotalLoQtySave = totalPiecesToBoxesPieces(totalLoadPieces, 24);
        }
      }

      // Fallback: query PickListExtracted directly if DriverLoad data is still 0
      // This handles cases where rgbTotalSellQty was not stored or was lost (old records)
      if (rgbTotalSellQty === 0 && driverLoad.pickListId) {
        try {
          const PickListExtracted = (await import('../models/PickListExtracted.js')).default;
          const plIdVal = driverLoad.pickListId?._id || driverLoad.pickListId;
          const plDoc = await PickListExtracted.findById(plIdVal)
            .select('rgbTotalSellQty rgbTotalLoQty items')
            .lean();
          if (plDoc) {
            if (plDoc.rgbTotalSellQty) {
              rgbTotalSellQty = plDoc.rgbTotalSellQty;
              rgbTotalLoQtySave = plDoc.rgbTotalLoQty || 0;
              console.log(`[RGB SAVE REPAIR] Got from PickListExtracted: rgbSellQty=${rgbTotalSellQty}`);
            } else if (plDoc.items?.length) {
              const rgbItems = plDoc.items.filter(item => {
                const cat1 = (item.category1 || '').toUpperCase();
                const cat2 = (item.category2 || '').toUpperCase();
                return cat1.includes('RGB') || cat2.includes('RGB') || item.isRgb === true;
              });
              const totalSellPieces = rgbItems.reduce((sum, item) => sum + boxesPiecesToTotalPieces(item.sellQty || 0, 24), 0);
              const rgbItemsTotal = totalPiecesToBoxesPieces(totalSellPieces, 24);
              if (rgbItemsTotal > 0) {
                rgbTotalSellQty = rgbItemsTotal;
                const totalLoadPieces = rgbItems.reduce((sum, item) => sum + boxesPiecesToTotalPieces(item.loQty || 0, 24), 0);
                rgbTotalLoQtySave = totalPiecesToBoxesPieces(totalLoadPieces, 24);
                console.log(`[RGB SAVE REPAIR] Computed from PickListExtracted items: rgbSellQty=${rgbTotalSellQty}`);
              }
            }
            // Durably patch DriverLoad so future reads and previews are also correct
            if (rgbTotalSellQty > 0) {
              await DriverLoad.findByIdAndUpdate(driverLoad._id, {
                $set: {
                  'pickListTotals.rgbTotalSellQty': rgbTotalSellQty,
                  'pickListTotals.rgbTotalLoQty': rgbTotalLoQtySave
                }
              });
              console.log(`[RGB SAVE REPAIR] Durably patched DriverLoad ${driverLoad._id}`);
            }
          }
        } catch (plErr) {
          console.warn('[RGB SAVE REPAIR] Could not fetch PickListExtracted:', plErr.message);
        }
      }

      // Crate (CRT) bill cancels must NOT affect RGB sell qty.
      // RGB sell qty is purely for glass bottles; crates are separate products.

      const driverEmptyBottlesReceived = updatedCollection.emptyBottlesReceived
        || updatedCollection.commonCollection?.emptyBottlesReceived || 0;

      const sellPieces = boxesPiecesToTotalPieces(rgbTotalSellQty, 24);
      const receivedPieces = driverEmptyBottlesReceived < 0
        ? -boxesPiecesToTotalPieces(Math.abs(driverEmptyBottlesReceived), 24)
        : boxesPiecesToTotalPieces(driverEmptyBottlesReceived, 24);
      const diffPieces = sellPieces - receivedPieces;
      const dayWiseShortMore = diffPieces >= 0
        ? totalPiecesToBoxesPieces(diffPieces, 24)
        : -totalPiecesToBoxesPieces(Math.abs(diffPieces), 24);

      const RGBTracking = (await import('../models/RGBTracking.js')).default;
      const previousRGBEntry = await RGBTracking.findOne({
        driverId: updatedCollection.driverId?._id || updatedCollection.driverId,
        date: { $lt: new Date() }
      }).sort({ date: -1 }).limit(1);

      const previousCumulative = previousRGBEntry?.cumulativeShortMore || 0;
      const cumSellPieces = boxesPiecesToTotalPieces(Math.abs(previousCumulative), 24) * (previousCumulative >= 0 ? 1 : -1);
      const cumPieces = cumSellPieces + diffPieces;
      const cumulativeShortMore = cumPieces >= 0
        ? totalPiecesToBoxesPieces(cumPieces, 24)
        : -totalPiecesToBoxesPieces(Math.abs(cumPieces), 24);

      // Use the load qty resolved above (may have been patched from PickListExtracted)
      let rgbTotalLoaded = rgbTotalLoQtySave || driverLoad.pickListTotals?.rgbTotalLoQty || 0;
      if (rgbTotalLoaded === 0 && driverLoad.pickListItems?.length > 0) {
        const rgbLoadItems = driverLoad.pickListItems.filter(item => {
          const cat1 = (item.category1 || '').toUpperCase();
          const cat2 = (item.category2 || '').toUpperCase();
          return cat1.includes('RGB') || cat2.includes('RGB') || item.isRgb === true;
        });
        const totalLoadPieces = rgbLoadItems.reduce((sum, item) => sum + boxesPiecesToTotalPieces(item.loQty || 0, 24), 0);
        rgbTotalLoaded = totalPiecesToBoxesPieces(totalLoadPieces, 24);
      }

      // Save rgbCalculation on the CashCollection document
      await CashCollection.findByIdAndUpdate(collectionId, {
        rgbCalculation: {
          totalRGBLoaded: rgbTotalLoaded,
          sellQty: rgbTotalSellQty,
          actualReturn: driverEmptyBottlesReceived,
          expectedReturn: rgbTotalSellQty,
          emptyField: 0,
          shortMore: dayWiseShortMore,
          dayWiseShort: dayWiseShortMore,
          cumulativeShort: cumulativeShortMore
        }
      });

      console.log('🍾 [RGB] Calculated on settlement save:', {
        rgbTotalSellQty,
        emptyBottlesReceived: driverEmptyBottlesReceived,
        dayWiseShortMore,
        cumulativeShortMore
      });

      // --- 2. Upsert RGBTracking ---
      const driverId = updatedCollection.driverId?._id || updatedCollection.driverId;
      const collectionDate = updatedCollection.collectionDate || new Date();
      const trackingDate = new Date(collectionDate);
      trackingDate.setHours(0, 0, 0, 0);

      await RGBTracking.findOneAndUpdate(
        { driverId, date: { $gte: trackingDate, $lt: new Date(trackingDate.getTime() + 24 * 60 * 60 * 1000) } },
        {
          driverId,
          driverName: updatedCollection.driverId?.name || driverLoad.driverName || '',
          driverLoadId: driverLoad._id,
          cashCollectionId: updatedCollection._id,
          loadNumber: driverLoad.loadNumber || '',
          pickListNumber: driverLoad.pickListId?.loadoutNo || '',
          date: collectionDate,
          rgbTotalSellQty,
          emptyBottlesReceived: driverEmptyBottlesReceived,
          dayWiseShortMore,
          previousCumulative,
          cumulativeShortMore,
          status: dayWiseShortMore > 0 ? 'Short' : (dayWiseShortMore < 0 ? 'More' : 'Equal')
        },
        { upsert: true, new: true }
      );
      console.log(`✅ [RGB] RGBTracking entry upserted on settlement save`);
    } else {
      console.log('ℹ️ [RGB] No driverLoad linked — skipping RGB calculation');
    }

    // --- 3. CRT Stock Update ---
    // Get empty bottles received, adjusted by crate bill cancels:
    // Negative bill cancel (-3): reduces expected empties (10 - 3 = 7)
    // Positive bill cancel (+3): increases expected empties (10 + 3 = 13)
    const previousRawEmptyBottles = collection.emptyBottlesReceived
      || collection.commonCollection?.emptyBottlesReceived || 0;
    const previousCrateBillCancelQty = collection.crateBillCancelCount || 0;
    const previousAppliedCRTQty = Number.isFinite(collection.crtStockAppliedQty)
      ? collection.crtStockAppliedQty
      : Math.max(0, previousRawEmptyBottles + previousCrateBillCancelQty);

    const rawEmptyBottles = updatedCollection.emptyBottlesReceived
      || updatedCollection.commonCollection?.emptyBottlesReceived || 0;
    // Use collection.crateBillCancelCount (in-memory value set by the extraction block earlier
    // in this function) rather than updatedCollection.crateBillCancelCount which could be stale
    // (updateData no longer resets it to 0, so re-reads from DB via updatedCollection would also
    // be correct, but in-memory collection is the most reliable source).
    const crateBillCancelQty = collection.crateBillCancelCount || 0;
    const emptyBottlesForCRT = Math.max(0, rawEmptyBottles + crateBillCancelQty);
    const crtStockDelta = collection.crtStockProcessed
      ? (emptyBottlesForCRT - previousAppliedCRTQty)
      : emptyBottlesForCRT;
    
    console.log(`🍾 CRT Stock Calculation: previousApplied=${previousAppliedCRTQty}, rawEmptyBottles=${rawEmptyBottles}, crateBillCancels=${crateBillCancelQty}, finalEmptyBottles=${emptyBottlesForCRT}, delta=${crtStockDelta}`);
    
    if (crtStockDelta !== 0) {
      const updatedCRT = await Product.findOneAndUpdate(
        { code: 'CRT' },
        { $inc: { quantity: crtStockDelta } },
        { new: true }
      );
      if (updatedCRT) {
        await CashCollection.findByIdAndUpdate(collectionId, {
          crtStockProcessed: true,
          crtStockAppliedQty: emptyBottlesForCRT
        });
        const action = crtStockDelta > 0 ? 'Added' : 'Removed';
        console.log(`📦 [CRT STOCK] ${action} ${Math.abs(crtStockDelta)} on settlement save (after adjusting for ${crateBillCancelQty} cancelled crates). New qty: ${updatedCRT.quantity}`);
      } else {
        console.warn('⚠️ [CRT STOCK] CRT product not found.');
      }
    } else {
      await CashCollection.findByIdAndUpdate(collectionId, {
        crtStockProcessed: true,
        crtStockAppliedQty: emptyBottlesForCRT
      });
      console.log('ℹ️ [CRT STOCK] No delta to apply — CRT stock already matches current settlement values');
    }

    // --- 4. EPC Stock Update ---
    // EPC and RGB Bottels bill-cancel items are tracked separately.
    // Their signed quantity is applied directly to the respective product floor stock.
    // We keep epcStockAppliedQty / rgbBottleStockAppliedQty as the last-applied value so
    // that unlock → edit → re-save computes the correct delta without double-counting.
    const allBCForSpecial = [
      ...(updatedCollection.picklistCollection?.billCancelItems || []),
      ...(updatedCollection.counterSalesCollection?.billCancelItems || [])
    ];
    const isEpcItem      = (item) => /\bepc\b/i.test(String(item?.productName || item?.productCode || ''));
    const isRgbBotItem   = (item) => /rgb.*bot/i.test(String(item?.productName || item?.productCode || ''));

    const epcBCQty      = allBCForSpecial.filter(isEpcItem)
      .reduce((sum, item) => sum + (parseFloat(item.quantity) || 0), 0);
    const rgbBotBCQty   = allBCForSpecial.filter(isRgbBotItem)
      .reduce((sum, item) => sum + (parseFloat(item.quantity) || 0), 0);

    const prevEpcApplied    = collection.epcStockAppliedQty    ?? 0;
    const prevRgbBotApplied = collection.rgbBottleStockAppliedQty ?? 0;
    const epcStockDelta     = epcBCQty    - prevEpcApplied;
    const rgbBotStockDelta  = rgbBotBCQty - prevRgbBotApplied;

    console.log(`📦 [EPC/RGBBOT] epcBC=${epcBCQty}, prevEpc=${prevEpcApplied}, epcDelta=${epcStockDelta}`);
    console.log(`📦 [EPC/RGBBOT] rgbBotBC=${rgbBotBCQty}, prevRgbBot=${prevRgbBotApplied}, rgbBotDelta=${rgbBotStockDelta}`);

    if (epcStockDelta !== 0) {
      const updatedEPC = await Product.findOneAndUpdate(
        { $or: [{ code: 'EPC' }, { name: /^epc$/i }] },
        { $inc: { quantity: epcStockDelta } },
        { new: true }
      );
      if (updatedEPC) {
        await CashCollection.findByIdAndUpdate(collectionId, { epcStockAppliedQty: epcBCQty });
        const epcAction = epcStockDelta > 0 ? 'Added' : 'Removed';
        console.log(`📦 [EPC STOCK] ${epcAction} ${Math.abs(epcStockDelta)}. New qty: ${updatedEPC.quantity}`);
      } else {
        console.warn('⚠️ [EPC STOCK] EPC product not found in DB (code=EPC or name=EPC).');
        // Still update applied qty so subsequent saves compute correct delta
        await CashCollection.findByIdAndUpdate(collectionId, { epcStockAppliedQty: epcBCQty });
      }
    } else if (epcBCQty !== prevEpcApplied) {
      await CashCollection.findByIdAndUpdate(collectionId, { epcStockAppliedQty: epcBCQty });
      console.log('ℹ️ [EPC STOCK] Zero delta — tracking updated.');
    }

    if (rgbBotStockDelta !== 0) {
      const updatedRgbBot = await Product.findOneAndUpdate(
        { $or: [{ code: { $regex: /^rgb.*bot/i } }, { name: /rgb.*bot/i }] },
        { $inc: { quantity: rgbBotStockDelta } },
        { new: true }
      );
      if (updatedRgbBot) {
        await CashCollection.findByIdAndUpdate(collectionId, { rgbBottleStockAppliedQty: rgbBotBCQty });
        const rgbBotAction = rgbBotStockDelta > 0 ? 'Added' : 'Removed';
        console.log(`📦 [RGBBOT STOCK] ${rgbBotAction} ${Math.abs(rgbBotStockDelta)}. New qty: ${updatedRgbBot.quantity}`);
      } else {
        console.warn('⚠️ [RGBBOT STOCK] RGB Bottels product not found in DB (name~=rgb.*bot).');
        await CashCollection.findByIdAndUpdate(collectionId, { rgbBottleStockAppliedQty: rgbBotBCQty });
      }
    } else if (rgbBotBCQty !== prevRgbBotApplied) {
      await CashCollection.findByIdAndUpdate(collectionId, { rgbBottleStockAppliedQty: rgbBotBCQty });
      console.log('ℹ️ [RGBBOT STOCK] Zero delta — tracking updated.');
    }

  } catch (rgbCrtError) {
    console.error('❌ [RGB/CRT] Error during settlement RGB+CRT processing:', rgbCrtError.message);
    warnings.push(`⚠️ RGB/CRT processing failed: ${rgbCrtError.message}`);
  }

  // Attach warnings to the returned object so controller can relay them
  if (warnings.length > 0) {
    console.warn(`⚠️ Settlement saved with ${warnings.length} warning(s):`, warnings);
    // Convert to plain object so we can attach warnings (Mongoose doc → POJO)
    const result = updatedCollection.toObject ? updatedCollection.toObject() : { ...updatedCollection };
    result._warnings = warnings;
    return result;
  }

  return updatedCollection;
};

/**
 * Unlock a fully-segregated collection so it can be edited.
 * Only resets the lock flag — does NOT reverse any downstream effects.
 * Admin only.
 */
export const unlockCollection = async (collectionId, unlockedBy) => {
  const collection = await CashCollection.findById(collectionId);
  if (!collection) throw new Error('Cash collection not found');
  if (collection.segregationStatus !== 'Fully Segregated') {
    throw new Error('Collection is not fully segregated — nothing to unlock');
  }

  await CashCollection.findByIdAndUpdate(collectionId, {
    $set: { segregationStatus: 'Partially Segregated' }
  });

  console.log(`🔓 Collection ${collectionId} unlocked by ${unlockedBy}`);
  collection.segregationStatus = 'Partially Segregated';
  return collection;
};

/**
 * Surgically update a single allocation entry after settlement and propagate changes
 * to all affected downstream documents (CreditLedger, ChequeManagement, CounterSaleOrder).
 *
 * tab: 'cheque' | 'credit' | 'creditReceived'
 * allocationId: subdocument _id (string)
 * newData: changed fields only
 */
export const surgicalUpdateAllocation = async (collectionId, tab, allocationId, newData, updatedBy) => {
  const collection = await CashCollection.findById(collectionId).lean();
  if (!collection) throw new Error('Cash collection not found');
  if (collection.segregationStatus === 'Fully Segregated') {
    throw new Error('Collection is locked. Unlock it first before editing.');
  }

  const results = { updated: [], skipped: [] };

  // ─── CHEQUE TAB ───────────────────────────────────────────────────────────
  if (tab === 'cheque') {
    const alloc = collection.chequeAllocations?.find(a => a._id?.toString() === allocationId);
    if (!alloc) throw new Error('Cheque allocation not found');

    const updateFields = {};
    if (newData.chequeNumber !== undefined) updateFields['chequeAllocations.$.chequeNumber'] = newData.chequeNumber;
    if (newData.amount !== undefined) updateFields['chequeAllocations.$.amount'] = parseFloat(newData.amount);
    if (newData.bankName !== undefined) updateFields['chequeAllocations.$.bankName'] = newData.bankName;
    if (newData.chequeDate !== undefined) updateFields['chequeAllocations.$.chequeDate'] = new Date(newData.chequeDate);
    if (newData.shopName !== undefined) updateFields['chequeAllocations.$.shopName'] = newData.shopName;
    if (newData.remarks !== undefined) updateFields['chequeAllocations.$.remarks'] = newData.remarks;

    await CashCollection.updateOne(
      { _id: collectionId, 'chequeAllocations._id': allocationId },
      { $set: updateFields }
    );
    results.updated.push('CashCollection.chequeAllocations');

    // Update matching ChequeManagement doc (matched by collectionId + old chequeNumber)
    const chequeFilter = { collectionId: collection._id, chequeNumber: alloc.chequeNumber };
    const chequeMgmt = await ChequeManagement.findOne(chequeFilter);
    if (chequeMgmt && chequeMgmt.status === 'Pending') {
      const chequeUpdate = {};
      if (newData.chequeNumber !== undefined) chequeUpdate.chequeNumber = newData.chequeNumber;
      if (newData.amount !== undefined) {
        chequeUpdate.amount = parseFloat(newData.amount);
        chequeUpdate.outstandingAmount = parseFloat(newData.amount) - (chequeMgmt.totalRecovered || 0);
      }
      if (newData.bankName !== undefined) chequeUpdate.bankName = newData.bankName;
      if (newData.chequeDate !== undefined) chequeUpdate.depositDate = new Date(newData.chequeDate);
      if (newData.shopName !== undefined) chequeUpdate.retailerName = newData.shopName;
      await ChequeManagement.updateOne({ _id: chequeMgmt._id }, { $set: chequeUpdate });
      results.updated.push('ChequeManagement');
    } else {
      results.skipped.push('ChequeManagement (not Pending or not found)');
    }
  }

  // ─── CREDIT TAB ───────────────────────────────────────────────────────────
  else if (tab === 'credit') {
    const alloc = collection.creditAllocations?.find(a => a._id?.toString() === allocationId);
    if (!alloc) throw new Error('Credit allocation not found');

    const updateFields = {};
    if (newData.creditAmount !== undefined) updateFields['creditAllocations.$.creditAmount'] = parseFloat(newData.creditAmount);
    if (newData.invoiceNumber !== undefined) updateFields['creditAllocations.$.invoiceNumber'] = newData.invoiceNumber;
    if (newData.shopName !== undefined) updateFields['creditAllocations.$.shopName'] = newData.shopName;
    if (newData.remarks !== undefined) updateFields['creditAllocations.$.remarks'] = newData.remarks;

    await CashCollection.updateOne(
      { _id: collectionId, 'creditAllocations._id': allocationId },
      { $set: updateFields }
    );
    results.updated.push('CashCollection.creditAllocations');

    // Update CreditLedger CREDIT_GIVEN entry matched by collectionId + invoiceNumber + CREDIT_GIVEN
    const oldInvoice = alloc.invoiceNumber;
    const ledgerEntry = await CreditLedger.findOne({
      collectionId: collection._id,
      transactionType: 'CREDIT_GIVEN',
      invoiceNumber: oldInvoice,
      customerName: alloc.shopName
    });

    if (ledgerEntry) {
      const ledgerUpdate = {};
      if (newData.creditAmount !== undefined) ledgerUpdate.amount = parseFloat(newData.creditAmount);
      if (newData.invoiceNumber !== undefined) ledgerUpdate.invoiceNumber = newData.invoiceNumber;
      if (newData.shopName !== undefined) ledgerUpdate.customerName = newData.shopName;
      if (newData.remarks !== undefined) ledgerUpdate.description = `Credit given - ${newData.remarks || 'Collection bifurcation'}`;
      await CreditLedger.updateOne({ _id: ledgerEntry._id }, { $set: ledgerUpdate });
      results.updated.push('CreditLedger (CREDIT_GIVEN)');
    } else {
      results.skipped.push('CreditLedger CREDIT_GIVEN (not found by collectionId+invoiceNumber+customerName)');
    }
  }

  // ─── CREDIT RECEIVED TAB ─────────────────────────────────────────────────
  else if (tab === 'creditReceived') {
    const alloc = collection.creditReceivedAllocations?.find(a => a._id?.toString() === allocationId);
    if (!alloc) throw new Error('Credit received allocation not found');

    const newTotal = (newData.cashAmount !== undefined ? parseFloat(newData.cashAmount) : (alloc.cashAmount || 0))
                   + (newData.chequeAmount !== undefined ? parseFloat(newData.chequeAmount) : (alloc.chequeAmount || 0));

    const updateFields = {};
    if (newData.cashAmount !== undefined) updateFields['creditReceivedAllocations.$.cashAmount'] = parseFloat(newData.cashAmount);
    if (newData.chequeAmount !== undefined) updateFields['creditReceivedAllocations.$.chequeAmount'] = parseFloat(newData.chequeAmount);
    if (newData.chequeNumber !== undefined) updateFields['creditReceivedAllocations.$.chequeNumber'] = newData.chequeNumber;
    if (newData.bankName !== undefined) updateFields['creditReceivedAllocations.$.bankName'] = newData.bankName;
    if (newData.chequeDate !== undefined) updateFields['creditReceivedAllocations.$.chequeDate'] = new Date(newData.chequeDate);
    if (newData.invoiceNumber !== undefined) updateFields['creditReceivedAllocations.$.invoiceNumber'] = newData.invoiceNumber;
    if (newData.shopName !== undefined) updateFields['creditReceivedAllocations.$.shopName'] = newData.shopName;
    if (newData.remarks !== undefined) updateFields['creditReceivedAllocations.$.remarks'] = newData.remarks;

    await CashCollection.updateOne(
      { _id: collectionId, 'creditReceivedAllocations._id': allocationId },
      { $set: updateFields }
    );
    results.updated.push('CashCollection.creditReceivedAllocations');

    const oldInvoice = alloc.invoiceNumber;
    const oldTotal = (alloc.cashAmount || 0) + (alloc.chequeAmount || 0);

    // Update CreditLedger CREDIT_RECEIVED entry
    const ledgerEntry = await CreditLedger.findOne({
      collectionId: collection._id,
      transactionType: 'CREDIT_RECEIVED',
      invoiceNumber: oldInvoice,
      customerName: alloc.shopName
    });

    if (ledgerEntry) {
      const ledgerUpdate = {};
      ledgerUpdate.amount = -Math.abs(newTotal);  // always negative
      if (newData.invoiceNumber !== undefined) ledgerUpdate.invoiceNumber = newData.invoiceNumber;
      if (newData.shopName !== undefined) ledgerUpdate.customerName = newData.shopName;
      if (newData.chequeNumber !== undefined) ledgerUpdate.chequeNumber = newData.chequeNumber;
      if (newData.bankName !== undefined) ledgerUpdate.bankName = newData.bankName;
      if (newData.chequeDate !== undefined) ledgerUpdate.chequeDate = new Date(newData.chequeDate);
      const isChequePay = (newData.chequeAmount !== undefined ? parseFloat(newData.chequeAmount) : (alloc.chequeAmount || 0)) > 0;
      ledgerUpdate.paymentMode = isChequePay ? 'CHEQUE' : 'CASH';
      await CreditLedger.updateOne({ _id: ledgerEntry._id }, { $set: ledgerUpdate });
      results.updated.push('CreditLedger (CREDIT_RECEIVED)');
    } else {
      results.skipped.push('CreditLedger CREDIT_RECEIVED (not found)');
    }

    // Update ChequeManagement if this was a cheque payment
    if ((alloc.chequeAmount || 0) > 0 || (newData.chequeAmount !== undefined && parseFloat(newData.chequeAmount) > 0)) {
      const chequeMgmt = await ChequeManagement.findOne({
        collectionId: collection._id,
        chequeNumber: alloc.chequeNumber,
        source: 'Credit Recovery'
      });
      if (chequeMgmt && chequeMgmt.status === 'Pending') {
        const chequeUpdate = {};
        if (newData.chequeNumber !== undefined) chequeUpdate.chequeNumber = newData.chequeNumber;
        if (newData.chequeAmount !== undefined) {
          chequeUpdate.amount = parseFloat(newData.chequeAmount);
          chequeUpdate.outstandingAmount = parseFloat(newData.chequeAmount) - (chequeMgmt.totalRecovered || 0);
        }
        if (newData.bankName !== undefined) chequeUpdate.bankName = newData.bankName;
        if (newData.chequeDate !== undefined) chequeUpdate.depositDate = new Date(newData.chequeDate);
        await ChequeManagement.updateOne({ _id: chequeMgmt._id }, { $set: chequeUpdate });
        results.updated.push('ChequeManagement (Credit Recovery)');
      } else {
        results.skipped.push('ChequeManagement Credit Recovery (not Pending or not found)');
      }
    }

    // Update CounterSaleOrder payment if this was a counter sale credit received
    const billRef = alloc.billReference;
    if (billRef?.type === 'Counter' && billRef?.billNumber) {
      const order = await CounterSaleOrder.findOne({ orderNumber: billRef.billNumber });
      if (order) {
        // Find the payment that matches the old amount and dates from this collection
        const payIdx = order.paymentDetails?.findIndex(p =>
          Math.abs((p.amount || 0) - oldTotal) < 0.01
        );
        if (payIdx >= 0) {
          if (newData.chequeNumber !== undefined) order.paymentDetails[payIdx].chequeNumber = newData.chequeNumber;
          if (newData.chequeDate !== undefined) order.paymentDetails[payIdx].chequeDate = new Date(newData.chequeDate);
          if (newData.bankName !== undefined) order.paymentDetails[payIdx].bankName = newData.bankName;
          if (newData.cashAmount !== undefined || newData.chequeAmount !== undefined) {
            order.paymentDetails[payIdx].amount = newTotal;
          }
          await order.save();
          results.updated.push('CounterSaleOrder.paymentDetails');
        } else {
          results.skipped.push('CounterSaleOrder payment (amount mismatch — not found)');
        }
      }
    }
  }
  
  // ─── BILL CANCEL EDIT/REMOVAL ───────────────────────────────────────────
  else if (tab === 'billCancel') {
    // allocationId is the _id of a billCancelItems entry nested under counterSalesCollection.orders[].billCancelItems
    const collDoc = await CashCollection.findById(collectionId);
    if (!collDoc) throw new Error('Cash collection not found');

    let found = false;
    let targetOrder = null;
    for (const order of collDoc.counterSalesCollection?.orders || []) {
      const idx = (order.billCancelItems || []).findIndex(b => String(b._id) === String(allocationId));
      if (idx >= 0) {
        const [removed] = order.billCancelItems.splice(idx, 1);
        order.totalBillCancelAmount = Math.max(0, (order.totalBillCancelAmount || 0) - (removed?.total || removed?.amount || 0));
        targetOrder = order;
        found = true;
        break;
      }
    }

    if (!found) throw new Error('Bill cancel item not found in collection');

    // Recompute collection-level total bill cancel
    let totalBillCancel = 0;
    for (const o of collDoc.counterSalesCollection.orders) totalBillCancel += o.totalBillCancelAmount || 0;
    collDoc.counterSalesCollection.totalBillCancelAmount = totalBillCancel;

    // Also remove any matching top-level admin allocations
    if (Array.isArray(collDoc.billCancelledAllocations)) {
      collDoc.billCancelledAllocations = collDoc.billCancelledAllocations.filter(a => {
        if (!a) return false;
        return !(String(a.counterSaleOrderId) === String(targetOrder.counterSaleOrderId) || String(a.orderNumber) === String(targetOrder.orderNumber));
      });
    }

    await collDoc.save();

    // Reverse credit/ledger effects
    try {
      await creditManagementService.reverseBillCancellation({ counterSaleOrderId: targetOrder.counterSaleOrderId, orderNumber: targetOrder.orderNumber, collectionId }, updatedBy);
      results.updated.push('billCancel (removed + credit reversal requested)');
    } catch (err) {
      console.error('Error reversing bill cancellation:', err);
      results.skipped.push('credit reversal failed');
    }

  }

  else {
    throw new Error(`Unknown tab: ${tab}. Must be 'cheque', 'credit', or 'creditReceived'`);
  }

  console.log(`✏️ Surgical update [${tab}] on collection ${collectionId}:`, results);
  return results;
};

/**
 * Delete cash collection (only if not verified)
 * Also resets the linked DriverLoad so the driver can re-submit
 */
export const deleteCashCollection = async (collectionId) => {
  const collection = await CashCollection.findById(collectionId);

  if (!collection) {
    throw new Error('Cash collection not found');
  }

  if (collection.status !== 'Submitted') {
    throw new Error('Only submitted collections can be deleted');
  }

  // Reset the linked DriverLoad so the driver can re-submit
  if (collection.driverLoadId) {
    await DriverLoad.findByIdAndUpdate(collection.driverLoadId, {
      $unset: { collectionId: 1 },
      collectionStatus: 'Pending',
      status: 'InProgress',  // Revert from 'Completed' so driver can re-submit
      completedAt: null,
      totalCollected: 0
    });
    console.log(`↩️ Reset DriverLoad ${collection.driverLoadId} → Pending (collection deleted)`);
  }

  // Reverse Counter Sale Bill Cancels if they were processed
  if (collection.counterSaleBillCancelProcessed) {
    console.log('🔄 Reverting counter sale bill cancels due to settlement deletion...');
    const oldCancelItems = collection.counterSalesCollection?.billCancelItems || [];
    const cancelsByOrder = {};
    for (const item of oldCancelItems) {
      if (item.orderId) {
        if (!cancelsByOrder[item.orderId]) cancelsByOrder[item.orderId] = [];
        cancelsByOrder[item.orderId].push(item);
      }
    }
    
    const CounterSaleOrder = (await import('../models/CounterSaleOrder.js')).default;
    const creditManagementService = await import('./creditManagementService.js');
    const CreditLedger = (await import('../models/CreditLedger.js')).default;

    for (const [orderId, items] of Object.entries(cancelsByOrder)) {
      try {
        const order = await CounterSaleOrder.findById(orderId);
        if (order) {
          const totalCancelAmount = items.reduce((sum, item) => sum + ((parseFloat(item.quantity) || 0) * (parseFloat(item.price) || 0)), 0);
          order.totalAmount = (order.totalAmount || 0) + totalCancelAmount;
          
          // Revert status if it was fully cancelled
          if (order.status === 'Cancelled') {
            order.status = 'Delivered';
          }
          
          // Re-evaluate payment status
          const paidSoFar = (order.paymentDetails || []).reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
          if (paidSoFar >= order.totalAmount && order.totalAmount > 0) {
            order.paymentStatus = 'Paid';
          } else if (paidSoFar > 0) {
            order.paymentStatus = 'Partial';
          } else {
            order.paymentStatus = 'Credited';
          }
          
          order.notes = `${order.notes || ''}\n[Auto] Reverted previous bill cancellation (₹${totalCancelAmount}) due to settlement deletion on ${new Date().toISOString().split('T')[0]}`;
          await order.save();

          // Reverse CreditManagement
          await creditManagementService.reverseBillCancellation({
            counterSaleOrderId: orderId,
            orderNumber: order.orderNumber,
            collectionId: collection._id
          }, null).catch(e => console.warn(`⚠️ CM reverse failed for ${orderId}:`, e.message));
        }
      } catch (err) {
        console.error(`❌ Error reverting order ${orderId}:`, err.message);
      }
    }

    // Delete the CreditLedger entries
    await CreditLedger.deleteMany({
      collectionId: collection._id,
      transactionType: 'BILL_CANCELLED',
      source: 'COUNTER_SALE'
    });

    // Reverse inventory additions
    try {
      const counterSaleRemoveByProductId = new Map();
      for (const item of oldCancelItems) {
        const isSpecialItem = /(crate|crt)|\bepc\b|rgb.*bot/i.test(item.productName || item.productCode || '');
        if (item.productId && item.quantity > 0 && !isSpecialItem) {
          const pid = item.productId.toString();
          if (!counterSaleRemoveByProductId.has(pid)) {
            counterSaleRemoveByProductId.set(pid, { qty: 0 });
          }
          counterSaleRemoveByProductId.get(pid).qty += item.quantity;
        }
      }
      
      if (counterSaleRemoveByProductId.size > 0) {
        const Product = (await import('../models/Product.js')).default;
        const { subtractBoxesPieces, extractPackSize } = await import('./stockService.js');
        const csProductDocs = await Product.find({ _id: { $in: [...counterSaleRemoveByProductId.keys()] } });
        
        await Promise.all(csProductDocs.map(async (product) => {
          const { qty: removeQty } = counterSaleRemoveByProductId.get(product._id.toString());
          const previousQty = product.quantity || 0;
          const packSize = extractPackSize(product.packSize);
          const newQty = subtractBoxesPieces(previousQty, removeQty, packSize);
          product.quantity = newQty;
          await product.save();
          console.log(`  🔄 Reverted floor stock: subtracted ${removeQty} (Pack: ${packSize}) → ${previousQty} → ${newQty}`);
        }));
      }
    } catch (invError) {
      console.error('❌ Error reverting inventory for counter sale bill cancels:', invError.message);
    }
    
    console.log('✅ Reverted previous counter sale bill cancels completely due to deletion.');
  }

  await CashCollection.findByIdAndDelete(collectionId);

  return { message: 'Cash collection deleted successfully. Driver can re-submit.' };
};

/**
 * Cancel a bill/collection (marks as cancelled, returns stock to inventory)
 */
export const cancelBill = async (collectionId, cancelledBy, cancellationReason) => {
  const collection = await CashCollection.findById(collectionId)
    .populate('dispatchId')
    .populate('driverId', 'name phone');

  if (!collection) {
    throw new Error('Cash collection not found');
  }

  if (collection.isCancelled) {
    throw new Error('Bill is already cancelled');
  }

  // Only allow cancellation if not reconciled
  if (collection.status === 'Reconciled') {
    throw new Error('Cannot cancel reconciled bills. Please contact admin.');
  }

  // Calculate the amount that was collected in this bill
  const cancelledAmount = collection.totalReceived || 0;

  // Mark collection as cancelled
  collection.isCancelled = true;
  collection.cancelledAt = new Date();
  collection.cancelledBy = cancelledBy;
  collection.cancellationReason = cancellationReason;
  collection.cancelledAmount = cancelledAmount;
  collection.status = 'Submitted'; // Keep as submitted but marked cancelled

  await collection.save();

  // TODO: Return stock to inventory (future implementation)
  // This would involve:
  // 1. Getting the products from the dispatch
  // 2. Adding them back to stock intake inventory
  // 3. Updating warehouse inventory

  return await CashCollection.findById(collectionId)
    .populate('driverId', 'name phone')
    .populate('dispatchId')
    .populate('cancelledBy', 'name');
};

/**
 * Get cancelled bills
 */
export const getCancelledBills = async (filters = {}) => {
  const { driverId, startDate, endDate, page = 1, limit = 20 } = filters;

  const query = { isCancelled: true };

  if (driverId) {
    query.driverId = driverId;
  }

  if (startDate || endDate) {
    query.cancelledAt = {};
    if (startDate) {
      query.cancelledAt.$gte = getLocalStartOfDay(startDate);
    }
    if (endDate) {
      query.cancelledAt.$lte = getLocalEndOfDay(endDate);
    }
  }

  const skip = (page - 1) * limit;

  const [bills, total] = await Promise.all([
    CashCollection.find(query)
      .populate('driverId', 'name phone')
      .populate('dispatchId')
      .populate('cancelledBy', 'name')
      .sort({ cancelledAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),  // OPTIMIZATION: Use lean() for read-only queries
    CashCollection.countDocuments(query)
  ]);

  return {
    bills,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  };
};

/**
 * Get Driver Credit Report
 * Shows all credits (variance) the driver is responsible to collect
 * Includes day-wise breakdown and overall summary
 */
export const getDriverCreditReport = async (driverId, filters = {}) => {
  const { startDate, endDate } = filters;

  // Build date query
  const dateQuery = {};
  if (startDate) {
    dateQuery.$gte = getLocalStartOfDay(startDate);
  }
  if (endDate) {
    dateQuery.$lte = getLocalEndOfDay(endDate);
  }

  const query = { 
    driverId,
  };
  
  if (Object.keys(dateQuery).length > 0) {
    query.collectionDate = dateQuery;
  }

  // Get all collections for this driver - ONLY those that have been segregated by admin
  const collections = await CashCollection.find(query)
    .populate('driverLoadId', 'loadNumber scheduledDate')
    .populate('pickListId', 'pickListNumber')
    .sort({ collectionDate: -1 })
    .lean();  // OPTIMIZATION: Use lean() for read-only queries

  // Build detailed credit items list - ONLY from admin bifurcated allocations
  const allCreditItems = [];
  let totalCreditsGiven = 0;
  let totalCreditsReceived = 0;
  let totalVariance = 0;

  for (const collection of collections) {
    const collectionDate = collection.collectionDate;
    const dateStr = collectionDate.toISOString().split('T')[0];
    const loadNumber = collection.driverLoadId?.loadNumber || collection.loadNumber || 'N/A';
    const segregationStatus = collection.segregationStatus || 'Pending';
    
    // ============ ADMIN BIFURCATED CREDIT ALLOCATIONS ============
    // This is the PRIMARY source - admin has allocated credits to specific customers
    const creditAllocations = collection.creditAllocations || [];
    
    for (const alloc of creditAllocations) {
      const creditAmount = alloc.creditAmount || 0;
      const receivedAmount = alloc.receivedAmount || 0;
      const pendingAmount = creditAmount - receivedAmount;
      
      if (creditAmount > 0) {
        allCreditItems.push({
          id: `${collection._id}_credit_${alloc._id || Math.random().toString(36).substr(2, 9)}`,
          collectionId: collection._id,
          date: dateStr,
          collectionDate,
          loadNumber,
          
          // Source info
          sourceType: 'Credit Allocation',
          segregationStatus,
          isSegregated: segregationStatus !== 'Pending',
          
          // Customer details from admin bifurcation
          customerName: alloc.shopName || 'Unknown Customer',
          customerPhone: alloc.shopPhone || '',
          customerType: alloc.shopType || 'Retailer',
          customerId: alloc.shopId,
          
          // Bill info
          invoiceNumber: alloc.invoiceNumber || alloc.billNumber || 'N/A',
          billNumber: alloc.billNumber || 'N/A',
          pickListNumber: collection.picklistCollection?.pickListNumber || collection.pickListId?.pickListNumber || 'N/A',
          
          // Bill reference (new - from schema enhancement)
          billReference: alloc.billReference ? {
            type: alloc.billReference.type,
            billNumber: alloc.billReference.billNumber,
            dispatchId: alloc.billReference.dispatchId
          } : null,
          
          // Amounts
          creditAmount: creditAmount,
          receivedAmount: receivedAmount,
          pendingAmount: pendingAmount,
          
          // Status
          isSettled: pendingAmount <= 0,
          status: pendingAmount <= 0 ? 'Settled' : 'Pending',
          
          // Additional info
          remarks: alloc.remarks || ''
        });
        
        totalCreditsGiven += creditAmount;
        totalCreditsReceived += receivedAmount;
      }
    }

    // ============ COUNTER SALES - Individual Order Credits ============
    // Only if admin has processed and the orders have credit amounts
    const counterSalesOrders = collection.counterSalesCollection?.orders || [];
    for (const order of counterSalesOrders) {
      const orderCredit = order.creditAmount || 0;
      if (orderCredit > 0) {
        // Check if this counter sale credit is already in creditAllocations
        const alreadyAllocated = creditAllocations.some(
          alloc => alloc.billNumber === order.orderNumber || 
                   (alloc.shopName === order.customerName && alloc.creditAmount === orderCredit)
        );
        
        if (!alreadyAllocated) {
          allCreditItems.push({
            id: `${collection._id}_counter_${order.counterSaleOrderId || order._id}`,
            collectionId: collection._id,
            date: dateStr,
            collectionDate,
            loadNumber,
            
            // Source info
            sourceType: 'Counter Sale',
            segregationStatus,
            isSegregated: false, // Counter sales need separate bifurcation
            
            // Customer details
            customerName: order.customerName || 'Counter Sale Customer',
            customerPhone: order.customerPhone || '',
            customerType: order.customerType || 'Retailer',
            
            // Order info
            orderNumber: order.orderNumber || 'N/A',
            billNumber: order.orderNumber || 'Counter Sale',
            pickListNumber: 'N/A',
            
            // Amounts
            expectedAmount: order.expectedAmount || 0,
            collectedAmount: order.totalCollected || 0,
            creditAmount: orderCredit,
            receivedAmount: 0,
            pendingAmount: orderCredit,
            
            // Status
            isSettled: false,
            status: 'Pending - Awaiting Bifurcation',
            deliveryStatus: order.deliveryStatus || 'Pending'
          });
          totalCreditsGiven += orderCredit;
        }
      }
    }

    // ============ UNSEGREGATED CREDITS (Pending Admin Action) ============
    // If collection has credits but no allocations, show as pending bifurcation
    const totalCreditInCollection = (collection.picklistCollection?.creditAmount || 0) +
                                     (collection.manualProductsCollection?.creditAmount || 0) +
                                     (collection.totalCreditGiven || 0);
    
    const allocatedCreditTotal = creditAllocations.reduce((sum, a) => sum + (a.creditAmount || 0), 0);
    const unallocatedCredit = totalCreditInCollection - allocatedCreditTotal;
    
    if (unallocatedCredit > 1 && segregationStatus === 'Pending') { // More than Rs.1 unallocated
      allCreditItems.push({
        id: `${collection._id}_unallocated`,
        collectionId: collection._id,
        date: dateStr,
        collectionDate,
        loadNumber,
        
        // Source info
        sourceType: 'Pending Bifurcation',
        segregationStatus: 'Pending',
        isSegregated: false,
        
        // Generic info
        customerName: 'Awaiting Admin Bifurcation',
        customerPhone: '',
        customerType: '',
        
        // Bill info
        billNumber: 'N/A',
        pickListNumber: collection.picklistCollection?.pickListNumber || 'N/A',
        
        // Amounts
        creditAmount: unallocatedCredit,
        receivedAmount: 0,
        pendingAmount: unallocatedCredit,
        
        // Status
        isSettled: false,
        status: 'Pending - Admin Bifurcation Required',
        
        remarks: 'This credit needs to be bifurcated by admin to specific customers'
      });
      // Note: Don't add to totalCreditsGiven again as it's already counted
    }

    // Calculate variance
    const expectedAmount = collection.grandTotals?.totalExpected || collection.expectedCash || 0;
    const collectedAmount = collection.grandTotals?.totalCollected || collection.totalReceived || 0;
    totalVariance += (expectedAmount - collectedAmount);
  }

  // Group credit items by date for day-wise view
  const dayWiseCredits = {};
  for (const item of allCreditItems) {
    const dateKey = item.date;
    if (!dayWiseCredits[dateKey]) {
      dayWiseCredits[dateKey] = {
        date: dateKey,
        items: [],
        totalCreditsGiven: 0,
        totalCreditsReceived: 0,
        netPending: 0,
        segregatedCount: 0,
        pendingBifurcationCount: 0
      };
    }
    dayWiseCredits[dateKey].items.push(item);
    dayWiseCredits[dateKey].totalCreditsGiven += item.creditAmount;
    dayWiseCredits[dateKey].totalCreditsReceived += (item.receivedAmount || 0);
    dayWiseCredits[dateKey].netPending += item.pendingAmount;
    
    if (item.isSegregated) {
      dayWiseCredits[dateKey].segregatedCount++;
    } else {
      dayWiseCredits[dateKey].pendingBifurcationCount++;
    }
  }

  // Get cumulative variance from last collection
  const lastCollection = await CashCollection.findOne({ driverId })
    .sort({ collectionDate: -1, createdAt: -1 })
    .select('cumulativeVariance');
  
  const cumulativeVariance = lastCollection?.cumulativeVariance || 0;

  // Get today's data specifically
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStr = today.toISOString().split('T')[0];
  const todayData = dayWiseCredits[todayStr] || {
    totalCreditsGiven: 0,
    totalCreditsReceived: 0,
    netPending: 0,
    items: []
  };

  // Separate items by status
  const segregatedItems = allCreditItems.filter(item => item.isSegregated && item.pendingAmount > 0);
  const pendingBifurcationItems = allCreditItems.filter(item => !item.isSegregated);
  const settledItems = allCreditItems.filter(item => item.isSettled);

  // Group credits by party (customer) - for driver to see all invoices per customer
  const partyWiseCredits = {};
  for (const item of allCreditItems) {
    // Skip if already settled
    if (item.isSettled) continue;
    
    const partyKey = item.customerId || item.customerName || 'Unknown';
    if (!partyWiseCredits[partyKey]) {
      partyWiseCredits[partyKey] = {
        customerId: item.customerId,
        customerName: item.customerName,
        customerPhone: item.customerPhone,
        customerType: item.customerType,
        invoices: [],
        totalCredit: 0,
        totalReceived: 0,
        totalPending: 0,
        invoiceCount: 0
      };
    }
    
    partyWiseCredits[partyKey].invoices.push({
      id: item.id,
      collectionId: item.collectionId,
      date: item.date,
      loadNumber: item.loadNumber,
      invoiceNumber: item.invoiceNumber || item.billNumber, // Invoice number for display
      billNumber: item.billNumber,
      pickListNumber: item.pickListNumber,
      billReference: item.billReference,
      creditAmount: item.creditAmount,
      receivedAmount: item.receivedAmount || 0,
      pendingAmount: item.pendingAmount,
      status: item.status,
      remarks: item.remarks,
      sourceType: item.sourceType
    });
    
    partyWiseCredits[partyKey].totalCredit += item.creditAmount;
    partyWiseCredits[partyKey].totalReceived += (item.receivedAmount || 0);
    partyWiseCredits[partyKey].totalPending += item.pendingAmount;
    partyWiseCredits[partyKey].invoiceCount++;
  }

  // Sort parties by pending amount (highest first)
  const partyWiseArray = Object.values(partyWiseCredits)
    .sort((a, b) => b.totalPending - a.totalPending);

  return {
    summary: {
      driverId,
      totalCreditItems: allCreditItems.length,
      totalCreditsGiven,
      totalCreditsReceived,
      netPending: totalCreditsGiven - totalCreditsReceived,
      totalVariance,
      cumulativeVariance,
      segregatedCount: segregatedItems.length,
      pendingBifurcationCount: pendingBifurcationItems.length,
      settledCount: settledItems.length,
      partyCount: partyWiseArray.length,
      today: {
        creditsGiven: todayData.totalCreditsGiven,
        creditsReceived: todayData.totalCreditsReceived,
        netPending: todayData.netPending,
        itemCount: todayData.items?.length || 0
      }
    },
    // Segregated credits - Admin has assigned to specific customers (MAIN VIEW FOR DRIVER)
    segregatedCredits: segregatedItems.sort((a, b) => new Date(b.collectionDate) - new Date(a.collectionDate)),
    // Pending bifurcation - Admin hasn't assigned yet
    pendingBifurcation: pendingBifurcationItems.sort((a, b) => new Date(b.collectionDate) - new Date(a.collectionDate)),
    // Settled credits - Already collected
    settledCredits: settledItems.sort((a, b) => new Date(b.collectionDate) - new Date(a.collectionDate)),
    // Party-wise grouped credits - invoices grouped by customer
    partyWiseCredits: partyWiseArray,
    // All credit items
    creditItems: allCreditItems.sort((a, b) => new Date(b.collectionDate) - new Date(a.collectionDate)),
    // Day-wise grouped data
    dayWise: Object.values(dayWiseCredits).sort((a, b) => new Date(b.date) - new Date(a.date))
  };
};

/**
 * Get all credit collections for admin dashboard
 * Returns all credit allocations across all drivers with filtering
 */
export const getCreditCollections = async (filters = {}) => {
  const { driverId, startDate, endDate } = filters;

  // Build date query
  const dateQuery = {};
  if (startDate) {
    dateQuery.$gte = getLocalStartOfDay(startDate);
  }
  if (endDate) {
    dateQuery.$lte = getLocalEndOfDay(endDate);
  }

  const query = {};
  
  if (driverId) {
    query.driverId = driverId;
  }
  
  if (Object.keys(dateQuery).length > 0) {
    query.collectionDate = dateQuery;
  }

  // Get all collections with credit allocations
  const collections = await CashCollection.find(query)
    .populate('driverId', 'name phone')
    .populate('driverLoadId', 'loadNumber scheduledDate')
    .populate('pickListId', 'pickListNumber')
    .sort({ collectionDate: -1 })
    .lean();  // OPTIMIZATION: Use lean() for read-only queries

  const allCreditItems = [];
  let totalCreditsGiven = 0;
  let totalCreditsReceived = 0;
  let segregatedCount = 0;
  let pendingBifurcationCount = 0;
  let settledCount = 0;

  for (const collection of collections) {
    const collectionDate = collection.collectionDate;
    const dateStr = collectionDate.toISOString().split('T')[0];
    const loadNumber = collection.driverLoadId?.loadNumber || collection.loadNumber || 'N/A';
    const segregationStatus = collection.segregationStatus || 'Pending';
    const driverName = collection.driverId?.name || 'Unknown Driver';
    
    // Get all credit allocations from this collection
    const creditAllocations = collection.creditAllocations || [];
    
    for (const alloc of creditAllocations) {
      const creditAmount = alloc.creditAmount || 0;
      const receivedAmount = alloc.receivedAmount || 0;
      const pendingAmount = creditAmount - receivedAmount;
      
      if (creditAmount > 0) {
        const item = {
          id: `${collection._id}_credit_${alloc._id || Math.random().toString(36).substr(2, 9)}`,
          collectionId: collection._id,
          date: dateStr,
          collectionDate,
          loadNumber,
          driverName,
          driverId: collection.driverId?._id,
          
          // Source info
          sourceType: 'Credit Allocation',
          segregationStatus,
          isSegregated: segregationStatus !== 'Pending',
          
          // Customer details
          customerName: alloc.shopName || 'Unknown Customer',
          customerPhone: alloc.shopPhone || '',
          customerType: alloc.shopType || 'Retailer',
          customerId: alloc.shopId,
          
          // Bill info
          billNumber: alloc.billNumber || 'N/A',
          pickListNumber: collection.picklistCollection?.pickListNumber || collection.pickListId?.pickListNumber || 'N/A',
          
          // Bill reference
          billReference: alloc.billReference ? {
            type: alloc.billReference.type,
            billNumber: alloc.billReference.billNumber,
            dispatchId: alloc.billReference.dispatchId
          } : null,
          
          // Amounts
          creditAmount: creditAmount,
          receivedAmount: receivedAmount,
          pendingAmount: pendingAmount,
          
          // Status
          isSettled: pendingAmount <= 0,
          status: pendingAmount <= 0 ? 'Settled' : 'Pending',
          
          // Additional info
          remarks: alloc.remarks || ''
        };
        
        allCreditItems.push(item);
        totalCreditsGiven += creditAmount;
        totalCreditsReceived += receivedAmount;
        
        if (item.isSettled) {
          settledCount++;
        } else if (item.isSegregated) {
          segregatedCount++;
        }
      }
    }
    
    // Check for unallocated credits
    const totalCreditInCollection = (collection.picklistCollection?.creditAmount || 0) +
                                     (collection.manualProductsCollection?.creditAmount || 0) +
                                     (collection.totalCreditGiven || 0);
    
    const allocatedCreditTotal = creditAllocations.reduce((sum, a) => sum + (a.creditAmount || 0), 0);
    const unallocatedCredit = totalCreditInCollection - allocatedCreditTotal;
    
    if (unallocatedCredit > 1 && segregationStatus === 'Pending') {
      allCreditItems.push({
        id: `${collection._id}_unallocated`,
        collectionId: collection._id,
        date: dateStr,
        collectionDate,
        loadNumber,
        driverName,
        driverId: collection.driverId?._id,
        
        sourceType: 'Pending Bifurcation',
        segregationStatus: 'Pending',
        isSegregated: false,
        
        customerName: 'Awaiting Admin Bifurcation',
        customerPhone: '',
        customerType: '',
        
        billNumber: 'N/A',
        pickListNumber: collection.picklistCollection?.pickListNumber || 'N/A',
        billReference: null,
        
        creditAmount: unallocatedCredit,
        receivedAmount: 0,
        pendingAmount: unallocatedCredit,
        
        isSettled: false,
        status: 'Pending - Admin Bifurcation Required',
        remarks: 'This credit needs to be bifurcated by admin to specific customers'
      });
      
      pendingBifurcationCount++;
    }
  }

  const summary = {
    totalCreditsGiven,
    totalCreditsReceived,
    netPending: totalCreditsGiven - totalCreditsReceived,
    segregatedCount,
    pendingBifurcationCount,
    settledCount,
    totalItems: allCreditItems.length
  };

  return {
    summary,
    items: allCreditItems
  };
};

/**
 * Get all cash allocations from daily cash collections
 * Similar structure to getCreditAllocations but for cash
 * 
 * @param {Object} filters - Filter options
 * @param {string} filters.driverId - Filter by driver ID
 * @param {string} filters.startDate - Filter by start date
 * @param {string} filters.endDate - Filter by end date
 * @returns {Object} - { summary, items }
 */
export const getCashAllocations = async (filters = {}) => {
  const { driverId, startDate, endDate, includeUnsegregated = false } = filters;

  // By default, only use fully segregated collections + credit-payment collections
  // For the expense available-denominations view we sometimes need to include
  // unsegregated/submitted collections (admin wants up-to-date drawer snapshot),
  // so callers can opt-in via `includeUnsegregated: true`.
  let query = {};

  if (!includeUnsegregated) {
    query = {
      $or: [
        { segregationStatus: 'Fully Segregated' },
        { isCreditPaymentCollection: true }
      ]
    };
  }

  if (driverId) {
    if (includeUnsegregated) {
      query.driverId = driverId;
    } else {
      // Credit-payment collections are admin/manual entries and should not be tied to driver filters.
      query.$and = [
        {
          $or: [
            { isCreditPaymentCollection: true, _id: null },
            { isCreditPaymentCollection: { $ne: true }, driverId }
          ]
        }
      ];
    }
  }
  
  if (startDate || endDate) {
    query.collectionDate = {};
    if (startDate) {
      query.collectionDate.$gte = getLocalStartOfDay(startDate);
    }
    if (endDate) {
      query.collectionDate.$lte = getLocalEndOfDay(endDate);
    }
  }
  
  const collections = await CashCollection.find(query)
    .populate('driverId', 'name')
    .populate('driverLoadId', 'loadNumber pickListNumber driverName')
    .sort({ collectionDate: -1 })
    .lean();  // OPTIMIZATION: Use lean() for read-only queries
  
  console.log(`📊 getCashAllocations: Found ${collections.length} collections (settled + credit payment collections)`);
  
  const allCashItems = [];
  let totalCashAllocated = 0;
  let segregatedCount = 0;
  let pendingBifurcationCount = 0;
  
  // Helper to normalize denomination format
  const normalizeDenominations = (denoms) => {
    if (!denoms || !Array.isArray(denoms) || denoms.length === 0) return [];
    return denoms.map(d => {
      const nv = Number(d.noteValue || d.note) || 0;
      const nc = Number(d.noteCount || d.count) || 0;
      return {
        noteValue: nv,
        noteCount: nc,
        totalAmount: Number(d.totalValue || d.amount) || (nv * nc)
      };
    }).filter(d => d.noteValue > 0 && d.noteCount !== 0);
  };

  const getDenominationTotal = (denoms = [], coins = 0) => {
    const notesTotal = (denoms || []).reduce((sum, d) => {
      const noteValue = Number(d.noteValue || 0);
      const noteCount = Number(d.noteCount || 0);
      const explicitTotal = Number(d.totalValue || d.totalAmount || 0);
      return sum + (explicitTotal > 0 ? explicitTotal : (noteValue * noteCount));
    }, 0);
    return notesTotal + (Number(coins) || 0);
  };

  // Legacy repair for display only: some older credit-payment rows were saved with
  // denomination arrays that don't add up to amount. Add a small adjustment so UI
  // shows the exact arithmetic (e.g., missing ₹10×-1).
  const reconcileDisplayDenoms = (denoms = [], coins = 0, targetAmount = 0) => {
    const out = [...(denoms || [])].map(d => ({ ...d }));
    let outCoins = Number(coins) || 0;
    const diff = Number(targetAmount || 0) - getDenominationTotal(out, outCoins);
    if (Math.abs(diff) <= 0.5) {
      return { denoms: out, coins: outCoins };
    }

    const tenCount = diff / 10;
    if (Number.isInteger(tenCount) && tenCount !== 0) {
      const tenIdx = out.findIndex(d => Number(d.noteValue) === 10);
      if (tenIdx >= 0) {
        const prev = Number(out[tenIdx].noteCount) || 0;
        const next = prev + tenCount;
        if (next === 0) {
          out.splice(tenIdx, 1);
        } else {
          out[tenIdx] = {
            ...out[tenIdx],
            noteCount: next,
            totalAmount: 10 * next
          };
        }
      } else {
        out.push({ noteValue: 10, noteCount: tenCount, totalAmount: 10 * tenCount });
      }
      return { denoms: out, coins: outCoins };
    }

    outCoins += diff;
    return { denoms: out, coins: outCoins };
  };
  
  for (const collection of collections) {
    const driverName = collection.driverId?.name || collection.driverName || 'Unknown Driver';
    const driverId = collection.driverId?._id?.toString();
    const collectionDate = collection.collectionDate;
    const collectionId = collection._id?.toString();
    const loadNum = collection.driverLoadId?.loadNumber || collection.loadNumber || '';
    const pickListNum = collection.driverLoadId?.pickListNumber || collection.picklistCollection?.pickListNumber || '';
    
    // Get root-level denominations as primary fallback (this is where driver app stores them)
    const rootDenoms = collection.denominations || [];
    const rootCoins = collection.coins || 0;
    
    console.log(`📊 Collection ${collectionId} - rootDenoms:`, JSON.stringify(rootDenoms?.slice(0, 2)), 'rootCoins:', rootCoins);

    // ===== CREDIT PAYMENT COLLECTIONS (from Credit Management / Party-wise Ledger) =====
    // These collections are created by credit ledger payment flow and should appear in Cash Collections
    // even though they are not part of normal driver segregation workflow.
    if (collection.isCreditPaymentCollection) {
      const creditPayments = Array.isArray(collection.creditPayments) ? collection.creditPayments : [];
      const adminDriverName = 'By Admin';

      if (creditPayments.length > 0) {
        for (let index = 0; index < creditPayments.length; index++) {
          const payment = creditPayments[index] || {};
          const paymentAmount = Number(payment.amount) || 0;
          if (paymentAmount <= 0) continue;

          const rawDenoms = normalizeDenominations(payment.denominations || []);
          const repaired = reconcileDisplayDenoms(rawDenoms, Number(payment.coins) || 0, paymentAmount);

          allCashItems.push({
            id: `credit-payment-${collectionId}-${index}`,
            collectionId,
            creditPaymentId: payment._id?.toString?.() || null,
            driverId: null,
            driverName: adminDriverName,
            date: payment.paymentDate || collectionDate,
            collectionDate: payment.paymentDate || collectionDate,
            customerName: payment.customerName || 'Credit Payment',
            customerPhone: '',
            customerType: 'By Admin',
            amount: paymentAmount,
            denominations: repaired.denoms,
            coins: repaired.coins,
            billNumber: payment.invoiceNumber || '',
            pickListNumber: '',
            loadNumber: loadNum || '',
            remarks: payment.description || 'Manual Entry by Admin - Credit Payment Received',
            isSegregated: true,
            status: 'Manual Entry',
            isCreditReceived: true,
            source: 'CreditReceived',
            canEdit: !!payment._id,
            canDelete: !!payment._id,
            editableType: 'CreditPayment',
            editableCollectionId: collectionId,
            editablePaymentId: payment._id?.toString?.() || null
          });

          totalCashAllocated += paymentAmount;
          segregatedCount++;
        }
      } else {
        // Backward compatibility: older credit-payment collections may only have root amount/denominations
        const fallbackAmount = Number(collection.totalCashCollected || collection.totalCollected || 0);
        if (fallbackAmount > 0) {
          allCashItems.push({
            id: `credit-payment-${collectionId}`,
            collectionId,
            driverId: null,
            driverName: adminDriverName,
            date: collectionDate,
            collectionDate,
            customerName: 'Credit Payment',
            customerPhone: '',
            customerType: 'By Admin',
            amount: fallbackAmount,
            denominations: normalizeDenominations(rootDenoms),
            coins: rootCoins,
            billNumber: '',
            pickListNumber: '',
            loadNumber: loadNum || '',
            remarks: 'Manual Entry by Admin - Credit Payment Received',
            isSegregated: true,
            status: 'Manual Entry',
            isCreditReceived: true,
            source: 'CreditReceived'
          });

          totalCashAllocated += fallbackAmount;
          segregatedCount++;
        }
      }

      // Skip normal source extraction to avoid duplicate rows for credit-payment collections.
      continue;
    }
    
    // ===== SOURCE 1: PICKLIST CASH =====
    const picklistCash = collection.picklistCollection?.cashCollection?.totalCash || 
                         collection.grandTotals?.totalCashCollected || 
                         collection.totalCashCollected || 0;
    // PRIORITY: 1. picklistCollection.cashCollection.denominations, 2. root denominations, 3. empty
    const picklistDenoms = (collection.picklistCollection?.cashCollection?.denominations?.length > 0 
                          ? collection.picklistCollection.cashCollection.denominations 
                          : rootDenoms) || [];
    // For coins: Only fall back to rootCoins when no commonCollection coins exist.
    // Root-level coins may actually be credit-received coins (stored in commonCollection),
    // so using them as picklist fallback would double-count them.
    const commonHasCoins = (collection.commonCollection?.combinedCashCoins || 0) > 0;
    const picklistCoins = (collection.picklistCollection?.cashCollection?.coins !== undefined 
                          ? collection.picklistCollection.cashCollection.coins 
                          : (commonHasCoins ? 0 : rootCoins)) || 0;
    
    if (picklistCash > 0) {
      console.log(`   [Picklist] Collection ${collectionId}: ₹${picklistCash}, denoms=${JSON.stringify(picklistDenoms)}`);
      allCashItems.push({
        id: `picklist-${collectionId}`,
        collectionId,
        driverId,
        driverName,
        date: collectionDate,
        collectionDate,
        customerName: `Picklist Collection`,
        customerPhone: '',
        customerType: 'Picklist',
        amount: picklistCash,
        denominations: normalizeDenominations(picklistDenoms),
        coins: picklistCoins,
        billNumber: pickListNum || '',
        pickListNumber: pickListNum || '',
        loadNumber: loadNum || '',
        remarks: 'Picklist Cash Collection',
        isSegregated: collection.segregationStatus === 'Fully Segregated',
        status: collection.segregationStatus === 'Fully Segregated' ? 'Segregated' : 'Pending Bifurcation',
        source: 'Picklist'
      });
      totalCashAllocated += picklistCash;
      if (collection.segregationStatus === 'Fully Segregated') {
        segregatedCount++;
      } else {
        pendingBifurcationCount++;
      }
    }
    
    // ===== SOURCE 2: MANUAL PRODUCTS CASH =====
    const manualCash = collection.manualProductsCollection?.cashCollection?.totalCash || 0;
    const manualDenoms = collection.manualProductsCollection?.cashCollection?.denominations || [];
    const manualCoins = collection.manualProductsCollection?.cashCollection?.coins || 0;
    
    if (manualCash > 0) {
      console.log(`   [Manual] Collection ${collectionId}: ₹${manualCash}`);
      allCashItems.push({
        id: `manual-${collectionId}`,
        collectionId,
        driverId,
        driverName,
        date: collectionDate,
        collectionDate,
        customerName: 'Manual Products Collection',
        customerPhone: '',
        customerType: 'Manual',
        amount: manualCash,
        denominations: normalizeDenominations(manualDenoms),
        coins: manualCoins,
        billNumber: '',
        pickListNumber: '',
        loadNumber: loadNum || '',
        remarks: 'Manual Products Cash Collection',
        isSegregated: collection.segregationStatus === 'Fully Segregated',
        status: collection.segregationStatus === 'Fully Segregated' ? 'Segregated' : 'Pending Bifurcation',
        source: 'Manual'
      });
      totalCashAllocated += manualCash;
      if (collection.segregationStatus === 'Fully Segregated') {
        segregatedCount++;
      } else {
        pendingBifurcationCount++;
      }
    }
    
    // ===== SOURCE 3: COUNTER SALE ORDERS CASH =====
    if (collection.counterSalesCollection?.orders && collection.counterSalesCollection.orders.length > 0) {
      for (const order of collection.counterSalesCollection.orders) {
        const orderCash = order.cashCollection?.totalCash || order.totalCollected || 0;
        const orderDenoms = order.cashCollection?.denominations || [];
        const orderCoins = order.cashCollection?.coins || 0;
        
        if (orderCash > 0) {
          console.log(`   [Counter Sale] Order ${order.orderNumber}: ₹${orderCash}, denoms=${JSON.stringify(orderDenoms)}`);
          allCashItems.push({
            id: `cs-${order.counterSaleOrderId || order._id || collectionId}`,
            collectionId,
            driverId,
            driverName: 'Counter Sale',
            date: collectionDate,
            collectionDate,
            customerName: order.customerName || 'Counter Sale Customer',
            customerPhone: order.customerPhone || '',
            customerType: 'Counter Sale',
            amount: orderCash,
            denominations: normalizeDenominations(orderDenoms),
            coins: orderCoins,
            billNumber: order.orderNumber || 'CS-N/A',
            pickListNumber: 'Counter Sale',
            loadNumber: 'Counter Sale',
            billReference: order.counterSaleOrderId?.toString() || null,
            remarks: order.notes || 'Counter Sale Cash Payment',
            isSegregated: true,
            status: 'Counter Sale',
            isCounterSale: true,
            source: 'CounterSale'
          });
          totalCashAllocated += orderCash;
          segregatedCount++;
        }
      }
    }
    
    // ===== COMMON TAB: Get combined denominations (driver enters one set for all Common tab cash) =====
    // Combined covers both Credit Received Cash + Bounce Received Cash together.
    // To avoid double-counting in totals, assign combined to Credit entry first;
    // if no Credit entry, assign to Bounce entry.
    const combinedDenoms = collection.commonCollection?.combinedCashDenominations || [];
    const combinedCoins = collection.commonCollection?.combinedCashCoins || 0;
    let combinedDenomsUsed = false; // Track to avoid double-counting
    
    // ===== SOURCE 4: CREDIT RECEIVED CASH + COUNTER SALES CASH (merged into one row) =====
    // The driver enters one combined denomination set covering creditReceivedCash + bounceReceivedCash
    // + counterSalesCash together. We merge counterSalesCash into this row so the displayed amount
    // matches the denomination total the driver actually handed over.
    const creditReceivedCash = collection.commonCollection?.creditReceivedCash || collection.creditReceivedCash || 0;
    const counterSalesCashCommon = collection.commonCollection?.counterSalesCash || collection.counterSalesCash || 0;
    const creditRowTotal = creditReceivedCash + counterSalesCashCommon;
    const bounceReceivedCash = collection.commonCollection?.bounceReceivedCash || collection.bounceReceivedCash || 0;

    // Prefer credit-specific denominations, but if they are stale/mismatched and combined
    // denominations match the row amount, use combined for consistent display.
    const creditReceivedIndividualDenoms = collection.commonCollection?.creditReceivedCashDenominations || [];
    const creditReceivedIndividualCoins = collection.commonCollection?.creditReceivedCashCoins || 0;
    const creditIndividualTotal = getDenominationTotal(creditReceivedIndividualDenoms, creditReceivedIndividualCoins);
    const combinedTotal = getDenominationTotal(combinedDenoms, combinedCoins);

    let useCombinedForCredit = false;
    let creditReceivedDenoms = creditReceivedIndividualDenoms;
    let creditReceivedCoins = creditReceivedIndividualCoins;

    const commonTabTotalExpected = creditRowTotal + bounceReceivedCash;

    if (combinedDenoms.length > 0) {
      if (creditReceivedIndividualDenoms.length === 0) {
        useCombinedForCredit = true;
      } else {
        const individualMatches = Math.abs(creditIndividualTotal - creditRowTotal) <= 0.5;
        const combinedMatchesExact = Math.abs(combinedTotal - creditRowTotal) <= 0.5;
        const combinedMatchesCommonTab = Math.abs(combinedTotal - commonTabTotalExpected) <= 0.5;
        
        // If individual doesn't match, or is 0, and combined matches either the row or the full tab, use combined
        if (!individualMatches && (combinedMatchesExact || combinedMatchesCommonTab)) {
          useCombinedForCredit = true;
        } else if (creditIndividualTotal === 0 && (combinedMatchesExact || combinedMatchesCommonTab)) {
          useCombinedForCredit = true;
        }
      }
    }

    if (useCombinedForCredit) {
      creditReceivedDenoms = combinedDenoms;
      creditReceivedCoins = combinedCoins;
    }
    
    if (creditRowTotal > 0) {
      if (useCombinedForCredit) combinedDenomsUsed = true;
      console.log(`   [Credit+Counter Received] Collection ${collectionId}: credit=₹${creditReceivedCash} counter=₹${counterSalesCashCommon} total=₹${creditRowTotal}, denoms=${JSON.stringify(creditReceivedDenoms)}, usedCombined=${useCombinedForCredit}`);
      allCashItems.push({
        id: `credit-received-${collectionId}`,
        collectionId,
        driverId,
        driverName,
        date: collectionDate,
        collectionDate,
        customerName: 'Credit Received',
        customerPhone: '',
        customerType: 'Credit Received',
        amount: creditRowTotal,
        denominations: normalizeDenominations(creditReceivedDenoms),
        coins: creditReceivedCoins,
        isCombinedDenominations: useCombinedForCredit,
        billNumber: '',
        pickListNumber: '',
        loadNumber: loadNum || '',
        remarks: counterSalesCashCommon > 0
          ? `Credit: ₹${creditReceivedCash} + Counter Sales: ₹${counterSalesCashCommon}`
          : 'Credit Received - Previous Dues Collection',
        isSegregated: true,
        status: 'Credit Received',
        isCreditReceived: true,
        source: 'CreditReceived'
      });
      totalCashAllocated += creditRowTotal;
      segregatedCount++;
    }
    
    // ===== SOURCE 5: BOUNCE RECEIVED CASH =====
    // bounceReceivedCash is already declared above for commonTabTotalExpected
    // Fall back to combined denominations ONLY if Credit didn't already use them (avoid double-counting).
    // Also recover from stale bounce-specific denomination snapshots.
    const bounceReceivedIndividualDenoms = collection.commonCollection?.bounceReceivedCashDenominations || [];
    const bounceReceivedIndividualCoins = collection.commonCollection?.bounceReceivedCashCoins || 0;
    const bounceIndividualTotal = getDenominationTotal(bounceReceivedIndividualDenoms, bounceReceivedIndividualCoins);

    let useCombinedForBounce = false;
    let bounceReceivedDenoms = bounceReceivedIndividualDenoms;
    let bounceReceivedCoins = bounceReceivedIndividualCoins;

    if (!combinedDenomsUsed && combinedDenoms.length > 0) {
      if (bounceReceivedIndividualDenoms.length === 0) {
        useCombinedForBounce = true;
      } else {
        const individualMatches = Math.abs(bounceIndividualTotal - bounceReceivedCash) <= 0.5;
        const combinedMatchesExact = Math.abs(combinedTotal - bounceReceivedCash) <= 0.5;
        const combinedMatchesCommonTab = typeof commonTabTotalExpected !== 'undefined' ? Math.abs(combinedTotal - commonTabTotalExpected) <= 0.5 : false;

        if (!individualMatches && (combinedMatchesExact || combinedMatchesCommonTab)) {
          useCombinedForBounce = true;
        } else if (bounceIndividualTotal === 0 && (combinedMatchesExact || combinedMatchesCommonTab)) {
          useCombinedForBounce = true;
        }
      }
    }

    if (useCombinedForBounce) {
      bounceReceivedDenoms = combinedDenoms;
      bounceReceivedCoins = combinedCoins;
    }
    
    if (bounceReceivedCash > 0) {
      if (useCombinedForBounce) combinedDenomsUsed = true;
      console.log(`   [Bounce Received] Collection ${collectionId}: ₹${bounceReceivedCash}, denoms=${JSON.stringify(bounceReceivedDenoms)}, usedCombined=${useCombinedForBounce}`);
      allCashItems.push({
        id: `bounce-received-${collectionId}`,
        collectionId,
        driverId,
        driverName,
        date: collectionDate,
        collectionDate,
        customerName: 'Bounce Received (Cheque Recovery)',
        customerPhone: '',
        customerType: 'Bounce Received',
        amount: bounceReceivedCash,
        denominations: normalizeDenominations(bounceReceivedDenoms),
        coins: bounceReceivedCoins,
        isCombinedDenominations: useCombinedForBounce, // Flag so frontend can label it
        billNumber: '',
        pickListNumber: '',
        loadNumber: loadNum || '',
        remarks: 'Bounce Received - Bounced Cheque Recovery',
        isSegregated: true,
        status: 'Bounce Received',
        isBounceReceived: true,
        source: 'BounceReceived'
      });
      totalCashAllocated += bounceReceivedCash;
      segregatedCount++;
    }

  }
  
  // ===== MANUAL CASH ENTRIES (admin-added counter cash) =====
  try {
    const manualQuery = {};
    if (filters.driverId) manualQuery.driverId = filters.driverId;
    if (filters.startDate || filters.endDate) {
      manualQuery.date = {};
      if (filters.startDate) manualQuery.date.$gte = new Date(filters.startDate);
      if (filters.endDate) {
        const ed = new Date(filters.endDate);
        ed.setHours(23, 59, 59, 999);
        manualQuery.date.$lte = ed;
      }
    }
    const manualEntries = await ManualCashEntry.find(manualQuery).lean();
    for (const entry of manualEntries) {
      allCashItems.push({
        id: `manual-entry-${entry._id}`,
        collectionId: entry._id.toString(),
        manualEntryId: entry._id.toString(),
        driverId: entry.driverId?.toString() || null,
        driverName: entry.driverName || 'Admin',
        date: entry.date,
        collectionDate: entry.date,
        customerName: entry.customerName,
        customerPhone: '',
        customerType: entry.customerType || 'Counter',
        amount: entry.amount,
        denominations: (entry.denominations || []).map(d => ({
          noteValue: d.noteValue,
          noteCount: d.noteCount,
          totalAmount: d.noteValue * d.noteCount
        })),
        coins: entry.coins || 0,
        billNumber: entry.billNumber || '',
        pickListNumber: '',
        loadNumber: entry.loadNumber || '',
        remarks: entry.remarks || 'Manual Counter Cash Entry',
        isSegregated: true,
        status: 'Manual Entry',
        isManualEntry: true,
        source: 'ManualEntry',
        canEdit: true,
        canDelete: true,
        editableType: 'ManualEntry',
        editableManualEntryId: entry._id.toString()
      });
      totalCashAllocated += entry.amount;
      segregatedCount++;
    }
    console.log(`📊 getCashAllocations: +${manualEntries.length} manual cash entries`);
  } catch (manualErr) {
    console.error('⚠️ Error fetching manual cash entries:', manualErr.message);
  }

  // Calculate denomination totals from all items
  const denominationTotals = {};
  let totalCoins = 0;
  
  for (const item of allCashItems) {
    if (item.denominations && item.denominations.length > 0) {
      for (const denom of item.denominations) {
        const noteValue = denom.noteValue;
        const noteCount = denom.noteCount || 0;
        if (noteValue > 0 && noteCount !== 0) {
          if (!denominationTotals[noteValue]) {
            denominationTotals[noteValue] = { noteValue, noteCount: 0, totalAmount: 0 };
          }
          denominationTotals[noteValue].noteCount += noteCount;
          denominationTotals[noteValue].totalAmount += noteValue * noteCount;
        }
      }
    }
    if (item.coins) {
      totalCoins += item.coins;
    }
  }
  
  // Convert to sorted array (highest denomination first)
  let denominationBreakdown = Object.values(denominationTotals)
    .sort((a, b) => b.noteValue - a.noteValue);
  
  // ===== APPLY DENOMINATION ADJUSTMENTS =====
  // Use the latest adjustment as the authoritative snapshot for note counts.
  // Delta math (subtract before/add after) can drift across repeated edits.
  try {
    const adjQuery = {};
    if (filters.startDate || filters.endDate) {
      adjQuery.adjustmentDate = {};
      if (filters.startDate) adjQuery.adjustmentDate.$gte = new Date(filters.startDate);
      if (filters.endDate) {
        const endD = new Date(filters.endDate);
        endD.setHours(23, 59, 59, 999);
        adjQuery.adjustmentDate.$lte = endD;
      }
    }
    const latestAdj = await DenominationAdjustment.findOne(adjQuery).sort({ createdAt: -1 });
    if (latestAdj) {
      console.log(`📊 Applying denomination adjustment snapshot from ${latestAdj.adjustedByName} at ${latestAdj.createdAt}`);

      const editableNotes = [2000, 500, 200, 100, 50, 20, 10];
      const adjustmentAfterMap = new Map(
        (latestAdj.after?.denominations || []).map((d) => [Number(d.noteValue), Number(d.noteCount) || 0])
      );
      const denominationMap = new Map(
        (denominationBreakdown || []).map((d) => [Number(d.noteValue), { ...d }])
      );

      // Override editable notes with the latest "after" snapshot exactly.
      // If a note is missing in the snapshot, it is treated as zero.
      for (const noteValue of editableNotes) {
        const snapshotCount = adjustmentAfterMap.get(noteValue) || 0;
        if (snapshotCount === 0) {
          denominationMap.delete(noteValue);
        } else {
          denominationMap.set(noteValue, {
            noteValue,
            noteCount: snapshotCount,
            totalAmount: noteValue * snapshotCount
          });
        }
      }

      totalCoins = Math.max(0, Number(latestAdj.after?.coins) || 0);

      denominationBreakdown = [...denominationMap.values()]
        .filter(d => Number(d.noteCount) !== 0)
        .sort((a, b) => b.noteValue - a.noteValue);
    }
  } catch (adjErr) {
    console.error('⚠️ Error applying denomination adjustments:', adjErr.message);
  }
  
  const summary = {
    totalCashAllocated,
    segregatedCount,
    pendingBifurcationCount,
    totalItems: allCashItems.length,
    denominationBreakdown,
    totalCoins,
    totalFromDenominations: denominationBreakdown.reduce((sum, d) => sum + d.totalAmount, 0) + totalCoins
  };
  
  console.log(`📊 getCashAllocations RESULT: ${allCashItems.length} items, totalCash: ${totalCashAllocated}`);
  console.log(`📊 Denominations: ${JSON.stringify(denominationBreakdown)}`);
  
  return {
    summary,
    items: allCashItems
  };
};

/**
 * Update a manual cash entry (admin-added counter cash)
 */
export const updateManualCashEntry = async (id, payload = {}) => {
  const entry = await ManualCashEntry.findById(id);
  if (!entry) {
    throw new Error('Manual cash entry not found');
  }

  const customerName = String(payload.customerName || '').trim();
  const date = payload.date ? new Date(payload.date) : null;
  const amount = Number(payload.amount);
  const denominations = normalizeManualDenominations(payload.denominations || []);
  const coins = Number(payload.coins) || 0;

  if (!customerName) throw new Error('Customer name is required');
  if (!date || Number.isNaN(date.getTime())) throw new Error('Valid date is required');
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Amount must be greater than 0');

  entry.customerName = customerName;
  entry.customerType = payload.customerType || entry.customerType || 'Retailer';
  entry.driverId = payload.driverId || null;
  entry.driverName = payload.driverName || '';
  entry.date = date;
  entry.billNumber = payload.billNumber || '';
  entry.loadNumber = payload.loadNumber || '';
  entry.amount = amount;
  entry.denominations = denominations;
  entry.coins = coins;
  entry.remarks = payload.remarks || '';

  try {
    await entry.save();
    return entry;
  } catch (saveErr) {
    const coinsValidationError = saveErr?.name === 'ValidationError' && saveErr?.errors?.coins;
    if (!coinsValidationError || coins >= 0) {
      throw saveErr;
    }

    await ManualCashEntry.collection.updateOne(
      { _id: entry._id },
      {
        $set: {
          customerName: entry.customerName,
          customerType: entry.customerType,
          driverId: entry.driverId,
          driverName: entry.driverName,
          date: entry.date,
          billNumber: entry.billNumber,
          loadNumber: entry.loadNumber,
          amount: entry.amount,
          denominations: entry.denominations,
          coins,
          remarks: entry.remarks,
          updatedAt: new Date()
        }
      }
    );

    const patched = await ManualCashEntry.findById(entry._id);
    return patched || entry;
  }
};

/**
 * Delete a manual cash entry (admin-added counter cash)
 */
export const deleteManualCashEntry = async (id) => {
  const entry = await ManualCashEntry.findById(id);
  if (!entry) {
    throw new Error('Manual cash entry not found');
  }
  await ManualCashEntry.findByIdAndDelete(id);
  return { message: 'Manual cash entry deleted successfully' };
};

/**
 * Update a credit payment cash entry (from invoice report payment)
 * Note: amount and invoice mapping are intentionally immutable here to avoid ledger side effects.
 */
export const updateCreditPaymentEntry = async (collectionId, paymentId, payload = {}) => {
  const collection = await CashCollection.findOne({
    _id: collectionId,
    isCreditPaymentCollection: true
  });

  if (!collection) {
    throw new Error('Credit payment collection not found');
  }

  const payment = collection.creditPayments.id(paymentId);
  if (!payment) {
    throw new Error('Credit payment entry not found');
  }

  const paymentDate = payload.date ? new Date(payload.date) : null;
  if (!paymentDate || Number.isNaN(paymentDate.getTime())) {
    throw new Error('Valid date is required');
  }

  const incomingAmount = Number(payload.amount);
  if (Number.isFinite(incomingAmount) && Math.abs(incomingAmount - (Number(payment.amount) || 0)) > 0.5) {
    throw new Error('Amount cannot be changed for invoice-report payment entry from this screen');
  }

  const normalizedDenoms = normalizeManualDenominations(payload.denominations || []);
  const coins = Number(payload.coins) || 0;
  const denomTotal = normalizedDenoms.reduce((sum, d) => sum + (d.noteValue * d.noteCount), 0) + coins;
  if (Math.abs(denomTotal - (Number(payment.amount) || 0)) > 0.5) {
    throw new Error('Denomination total must match the existing payment amount');
  }

  payment.customerName = String(payload.customerName || payment.customerName || '').trim() || payment.customerName;
  payment.customerType = payload.customerType || payment.customerType || 'Other';
  payment.paymentDate = paymentDate;
  payment.denominations = normalizedDenoms;
  payment.coins = coins;
  payment.description = payload.remarks || payment.description || '';

  recomputeCreditPaymentCollectionTotals(collection);
  await collection.save();

  return {
    collectionId: collection._id,
    paymentId: payment._id,
    amount: payment.amount
  };
};

/**
 * Delete a credit payment cash entry (from invoice report payment)
 */
export const deleteCreditPaymentEntry = async (collectionId, paymentId) => {
  const collection = await CashCollection.findOne({
    _id: collectionId,
    isCreditPaymentCollection: true
  });

  if (!collection) {
    throw new Error('Credit payment collection not found');
  }

  const payment = collection.creditPayments.id(paymentId);
  if (!payment) {
    throw new Error('Credit payment entry not found');
  }

  payment.deleteOne();
  recomputeCreditPaymentCollectionTotals(collection);
  await collection.save();

  return {
    message: 'Credit payment cash entry deleted successfully',
    data: {
      collectionId: collection._id,
      remainingEntries: collection.creditPayments.length
    }
  };
};

/**
 * Get driver-wise RGB statistics
 * Returns RGB stats grouped by driver for admin dashboard
 * Enhanced with: Cash Short/More, Sale Details (Picklist, Counter Sales, Bill Cancel)
 */
export const getDriverWiseRGBStats = async (startDate, endDate, driverId = null) => {
  const normalizedStartDate = startDate ? new Date(startDate) : null;
  const normalizedEndDate = endDate ? new Date(endDate) : null;
  const isSingleDayFilter = !!(
    normalizedStartDate &&
    normalizedEndDate &&
    normalizedStartDate.toDateString() === normalizedEndDate.toDateString()
  );

  const query = {};
  
  if (startDate || endDate) {
    query.collectionDate = {};
    if (startDate) {
      // Start of day
      const startDateObj = new Date(startDate);
      startDateObj.setHours(0, 0, 0, 0);
      query.collectionDate.$gte = startDateObj;
    }
    if (endDate) {
      // End of day
      const endDateObj = new Date(endDate);
      endDateObj.setHours(23, 59, 59, 999);
      query.collectionDate.$lte = endDateObj;
    }
  }
  
  console.log('[RGB Stats] Query:', JSON.stringify(query));
  
  // Only include collections where settlement has been saved (Fully Segregated)
  // RGB calculation is now deferred to settlement save, so unsettled collections
  // won't have rgbCalculation and should not appear in RGB stats.
  query.segregationStatus = 'Fully Segregated';

  if (driverId && mongoose.Types.ObjectId.isValid(driverId)) {
    query.driverId = new mongoose.Types.ObjectId(driverId);
  }
  
  // First, let's check how many total CashCollections exist
  const totalCollections = await CashCollection.countDocuments({});
  const settledCollections = await CashCollection.countDocuments({ segregationStatus: 'Fully Segregated' });
  const collectionsWithRgb = await CashCollection.countDocuments({ 'rgbCalculation': { $exists: true } });
  console.log(`[RGB Stats] Total collections: ${totalCollections}, Settled: ${settledCollections}, With rgbCalculation: ${collectionsWithRgb}`);
  
  // Get ALL collections (not just RGB) for complete stats
  const collections = await CashCollection.find(query)
    .populate('driverId', 'name phone')
    .populate('driverLoadId', 'pickListTotals pickListItems counterSalesTotals counterSalesOrders loadNumber')
    .sort({ collectionDate: -1 })
    .lean();  // OPTIMIZATION: Use lean() for read-only queries

  let cumulativeCollections = collections;
  if (isSingleDayFilter) {
    const monthStart = new Date(normalizedEndDate.getFullYear(), normalizedEndDate.getMonth(), 1, 0, 0, 0, 0);
    const cumulativeQuery = {
      segregationStatus: 'Fully Segregated',
      collectionDate: {
        $gte: monthStart,
        $lte: new Date(normalizedEndDate.getFullYear(), normalizedEndDate.getMonth(), normalizedEndDate.getDate(), 23, 59, 59, 999)
      }
    };

    if (driverId && mongoose.Types.ObjectId.isValid(driverId)) {
      cumulativeQuery.driverId = new mongoose.Types.ObjectId(driverId);
    }

    cumulativeCollections = await CashCollection.find(cumulativeQuery)
      .populate('driverId', 'name phone')
      .populate('driverLoadId', 'pickListTotals pickListItems counterSalesTotals counterSalesOrders loadNumber')
      .sort({ collectionDate: -1 })
      .lean();
  }
  
  console.log(`[RGB Stats] Found ${collections.length} collections`);

  // RGB quantities are in boxes.pieces (base-24 pieces), so signed arithmetic must be done in pieces.
  const toSignedPieces = (boxesPiecesValue) => {
    const n = Number(boxesPiecesValue || 0);
    if (!n) return 0;
    const sign = n < 0 ? -1 : 1;
    return sign * boxesPiecesToTotalPieces(Math.abs(n), 24);
  };
  const fromSignedPieces = (totalPieces) => {
    if (!totalPieces) return 0;
    return totalPieces >= 0
      ? totalPiecesToBoxesPieces(totalPieces, 24)
      : -totalPiecesToBoxesPieces(Math.abs(totalPieces), 24);
  };

  const calculateCollectionMetrics = (collection) => {
    const rgb = collection.rgbCalculation;
    const salesQtyOverrides = collection.salesQtyOverrides || {};
    const hasSalesQtyOverride = ['picklistSold', 'picklistBillCancel', 'counterSold', 'counterBillCancel']
      .some((key) => salesQtyOverrides?.[key] !== undefined && salesQtyOverrides?.[key] !== null);

    const toNum = (value) => Number(value || 0);
    let sellQty = 0;
    let totalLoaded = 0;
    let actualReturn = 0;
    let dayWiseShort = 0;

    if (rgb) {
      if (rgb.dayWiseShort !== undefined && rgb.dayWiseShort !== null) {
        dayWiseShort = Number(rgb.dayWiseShort) || 0;
      }
      sellQty = rgb.sellQty || 0;
      totalLoaded = rgb.totalRGBLoaded || 0;
      actualReturn = (rgb.actualReturn !== undefined && rgb.actualReturn !== null && rgb.actualReturn !== 0)
        ? rgb.actualReturn
        : (collection.emptyBottlesReceived ?? rgb.actualReturn ?? 0);

      if (sellQty === 0 && collection.driverLoadId) {
        sellQty = collection.driverLoadId.pickListTotals?.rgbTotalSellQty || 0;
        totalLoaded = collection.driverLoadId.pickListTotals?.rgbTotalLoQty || 0;

        if (sellQty === 0 && collection.driverLoadId.pickListItems?.length > 0) {
          const rgbItems = collection.driverLoadId.pickListItems.filter(item => {
            const cat1 = (item.category1 || '').toUpperCase();
            const cat2 = (item.category2 || '').toUpperCase();
            return cat1.includes('RGB') || cat2.includes('RGB') || item.isRgb === true;
          });
          const totalSellPieces = rgbItems.reduce((sum, item) => sum + boxesPiecesToTotalPieces(item.sellQty || 0, 24), 0);
          sellQty = totalPiecesToBoxesPieces(totalSellPieces, 24);
          const totalLoadPieces = rgbItems.reduce((sum, item) => sum + boxesPiecesToTotalPieces(item.loQty || 0, 24), 0);
          totalLoaded = totalPiecesToBoxesPieces(totalLoadPieces, 24);
        }
      }

      if (rgb.dayWiseShort === undefined || rgb.dayWiseShort === null) {
        const _sp = boxesPiecesToTotalPieces(sellQty, 24);
        const _rp = actualReturn < 0
          ? -boxesPiecesToTotalPieces(Math.abs(actualReturn), 24)
          : boxesPiecesToTotalPieces(actualReturn, 24);
        const _dp = _sp - _rp;
        dayWiseShort = _dp >= 0 ? totalPiecesToBoxesPieces(_dp, 24) : -totalPiecesToBoxesPieces(Math.abs(_dp), 24);
      }
    }

    const picklistSale = collection.grandTotals?.totalExpected || 
                         collection.picklistCollection?.expectedAmount ||
                         collection.driverLoadId?.pickListTotals?.totalCollected || 0;
    const counterSale = collection.counterSalesCollection?.totalExpected ||
                        collection.driverLoadId?.counterSalesTotals?.totalAmount || 0;
    const billCancelAmount = collection.totalBillCancelAmount || 
                             collection.grandTotals?.totalBillCancelAmount || 0;

    const picklistLoadedQty = collection.driverLoadId?.pickListTotals?.totalLoQty || 0;
    const picklistSellQtyRaw = collection.driverLoadId?.pickListTotals?.totalSellQty || 0;
    const picklistReturnQty = collection.driverLoadId?.pickListTotals?.totalLoadInQty || 0;
    const counterSaleItemCountRaw = collection.driverLoadId?.counterSalesTotals?.totalItems || 
                    collection.counterSalesCollection?.orders?.reduce((sum, o) => sum + (o.items?.length || 0), 0) || 0;
    const plBCItems = collection.picklistCollection?.billCancelItems || [];
    const csBCItems = collection.counterSalesCollection?.billCancelItems || [];
    const topLevelBCItems = collection.billCancelItems || [];
    // Match both "Crate" and "CRT" product codes (substring match)
    const nonCrateQty = (items = []) => items
      .filter(item => !/(crate|crt)|\bepc\b|rgb.*bot/i.test(String(item?.productName || item?.productCode || '')))
      .reduce((sum, item) => sum + (item.quantity || 0), 0);
    let picklistBillCancelQty, csBillCancelQty;
    if (plBCItems.length > 0 || csBCItems.length > 0) {
      picklistBillCancelQty = nonCrateQty(plBCItems);
      csBillCancelQty = nonCrateQty(csBCItems);
    } else {
      picklistBillCancelQty = nonCrateQty(topLevelBCItems);
      csBillCancelQty = 0;
    }

    // Per-collection source values from driverLoadId are AUTHORITATIVE.
    // salesQtyOverrides may be stale (set from aggregated stats by old bug).
    // Only honour override when no per-collection data exists — matches
    // the frontend getSalesQtyBreakdown() logic exactly.
    const picklistSellQty = (picklistSellQtyRaw > 0)
      ? picklistSellQtyRaw
      : (hasSalesQtyOverride ? toNum(salesQtyOverrides.picklistSold) : picklistSellQtyRaw);
    const counterSaleItemCount = (counterSaleItemCountRaw > 0)
      ? counterSaleItemCountRaw
      : (hasSalesQtyOverride ? toNum(salesQtyOverrides.counterSold) : counterSaleItemCountRaw);
    picklistBillCancelQty = hasSalesQtyOverride ? toNum(salesQtyOverrides.picklistBillCancel) : picklistBillCancelQty;
    csBillCancelQty = hasSalesQtyOverride ? toNum(salesQtyOverrides.counterBillCancel) : csBillCancelQty;

    if (hasSalesQtyOverride && rgb && (rgb.dayWiseShort === undefined || rgb.dayWiseShort === null)) {
      sellQty = (picklistSellQty - picklistBillCancelQty) + (counterSaleItemCount - csBillCancelQty);
      const _sp = boxesPiecesToTotalPieces(sellQty, 24);
      const _rp = actualReturn < 0
        ? -boxesPiecesToTotalPieces(Math.abs(actualReturn), 24)
        : boxesPiecesToTotalPieces(actualReturn, 24);
      const _dp = _sp - _rp;
      dayWiseShort = _dp >= 0 ? totalPiecesToBoxesPieces(_dp, 24) : -totalPiecesToBoxesPieces(Math.abs(_dp), 24);
    }
    const billCancelItemCount = picklistBillCancelQty + csBillCancelQty;

    const netPicklistSale = picklistSale - billCancelAmount;
    const netCounterSale = counterSale;
    const totalSaleAmount = picklistSale + counterSale;
    const netTotalSale = totalSaleAmount - billCancelAmount;

    const plExpected = collection.picklistCollection?.expectedAmount || 0;
    const plCash = collection.picklistCollection?.cashCollection?.totalCash || 0;
    const plCheque = collection.picklistCollection?.chequeAmount || 0;
    const plCredit = collection.picklistCollection?.creditAmount || 0;
    const plBillCancelAmt = collection.picklistCollection?.totalBillCancelAmount || collection.picklistCollection?.billCancelAmount || 0;
    const plDailyExpense = collection.commonCollection?.dailyExpenseAmount || collection.dailyExpenseAmount || 0;
    const cashShortMore = plExpected - (plBillCancelAmt + plCash + plCheque + plCredit + plDailyExpense);

    const expectedCash = totalSaleAmount;
    const cashCollected = collection.grandTotals?.totalCashCollected || collection.totalCashCollected || 0;
    const chequeCollected = collection.grandTotals?.totalChequeCollected || collection.totalChequeReceived || 0;
    const creditGiven = collection.grandTotals?.totalCreditGiven || collection.totalCreditGiven || 0;

    return {
      rgb,
      totalLoaded,
      sellQty,
      actualReturn,
      dayWiseShort,
      picklistSale,
      counterSale,
      billCancelAmount,
      picklistLoadedQty,
      picklistSellQty,
      picklistReturnQty,
      counterSaleItemCount,
      billCancelItemCount,
      picklistBillCancelQty,
      csBillCancelQty,
      netPicklistSale,
      netCounterSale,
      totalSaleAmount,
      netTotalSale,
      cashShortMore,
      expectedCash,
      cashCollected,
      chequeCollected,
      creditGiven
    };
  };

  // Build cumulative RGB from opening + signed day-wise deltas in the selected cumulative period.
  // This avoids stale/reset cumulative values on later records from overriding arithmetic truth.
  const cumulativeCashDeltaByDriver = new Map(); // driverId -> sum of period day cash short/more
  const cumulativeRgbPiecesByDriver = new Map(); // driverId -> signed total pieces in cumulative period

  let cumulativeBaseStart = null;
  if (isSingleDayFilter && normalizedEndDate) {
    cumulativeBaseStart = new Date(normalizedEndDate.getFullYear(), normalizedEndDate.getMonth(), 1, 0, 0, 0, 0);
  } else if (normalizedStartDate) {
    cumulativeBaseStart = new Date(normalizedStartDate);
    cumulativeBaseStart.setHours(0, 0, 0, 0);
  }

  const cumulativeDriverIds = [...new Set(
    cumulativeCollections
      .map(c => c.driverId?._id?.toString())
      .filter(Boolean)
  )];

  const openingCumulativeMap = new Map(); // driverId -> opening cumulative RGB (boxes.pieces)
  const openingCashMap = new Map(); // driverId -> opening cumulative Cash short/more
  if (cumulativeBaseStart && cumulativeDriverIds.length > 0) {
    // ── RECOMPUTE opening from ALL prior collections (matches monthly-view logic) ──
    // Previously this took only the latest prior record's stored cumulativeShort,
    // which could be stale. Now we sum every prior day-wise short from scratch.
    const prevCollections = await CashCollection.find({
      segregationStatus: 'Fully Segregated',
      collectionDate: { $lt: cumulativeBaseStart },
      driverId: { $in: cumulativeDriverIds }
    })
      .sort({ collectionDate: 1 })
      .select('driverId rgbCalculation emptyBottlesReceived picklistCollection commonCollection dailyExpenseAmount')
      .lean();

    const openingRgbPiecesMap = new Map(); // driverId -> cumulative signed pieces

    for (const pc of prevCollections) {
      const did = pc.driverId?.toString();
      if (!did) continue;

      // RGB: compute dayWiseShort for this prior collection and accumulate
      const rgb = pc.rgbCalculation;
      let dayWiseShort = 0;
      if (rgb) {
        if (rgb.dayWiseShort !== undefined && rgb.dayWiseShort !== null) {
          dayWiseShort = Number(rgb.dayWiseShort) || 0;
        } else {
          const sellQty = rgb.sellQty || 0;
          const actualReturn = (rgb.actualReturn !== undefined && rgb.actualReturn !== null && rgb.actualReturn !== 0)
            ? rgb.actualReturn : (pc.emptyBottlesReceived ?? 0);
          const sp = boxesPiecesToTotalPieces(sellQty, 24);
          const rp = actualReturn < 0
            ? -boxesPiecesToTotalPieces(Math.abs(actualReturn), 24)
            : boxesPiecesToTotalPieces(actualReturn, 24);
          const dp = sp - rp;
          dayWiseShort = dp >= 0 ? totalPiecesToBoxesPieces(dp, 24) : -totalPiecesToBoxesPieces(Math.abs(dp), 24);
        }
      }
      openingRgbPiecesMap.set(did, (openingRgbPiecesMap.get(did) || 0) + toSignedPieces(dayWiseShort));

      // Cash: compute and accumulate (sum of ALL prior, not just latest)
      const plExp = pc.picklistCollection?.expectedAmount || 0;
      const plCash = pc.picklistCollection?.cashCollection?.totalCash || 0;
      const plCheque = pc.picklistCollection?.chequeAmount || 0;
      const plCredit = pc.picklistCollection?.creditAmount || 0;
      const plBCamt = pc.picklistCollection?.totalBillCancelAmount || pc.picklistCollection?.billCancelAmount || 0;
      const plExpense = pc.commonCollection?.dailyExpenseAmount || pc.dailyExpenseAmount || 0;
      const cashShortMore = plExp - (plBCamt + plCash + plCheque + plCredit + plExpense);
      openingCashMap.set(did, (openingCashMap.get(did) || 0) + cashShortMore);
    }

    // Convert summed RGB pieces to boxes.pieces format
    for (const [did, pieces] of openingRgbPiecesMap.entries()) {
      openingCumulativeMap.set(did, fromSignedPieces(pieces));
    }
  }

  for (const collection of cumulativeCollections) {
    const driverId = collection.driverId?._id?.toString();
    if (!driverId) continue;
    
    const metrics = calculateCollectionMetrics(collection);

    const currentRgbPieces = cumulativeRgbPiecesByDriver.get(driverId) || 0;
    cumulativeRgbPiecesByDriver.set(driverId, currentRgbPieces + toSignedPieces(metrics.dayWiseShort));
    
    // For cash, compute from this collection's data (since cash cumulative may not be stored the same way)
    const plExp = collection.picklistCollection?.expectedAmount || 0;
    const plCash = collection.picklistCollection?.cashCollection?.totalCash || 0;
    const plCheque = collection.picklistCollection?.chequeAmount || 0;
    const plCredit = collection.picklistCollection?.creditAmount || 0;
    const plBCamt = collection.picklistCollection?.totalBillCancelAmount || collection.picklistCollection?.billCancelAmount || 0;
    const plExpense = collection.commonCollection?.dailyExpenseAmount || collection.dailyExpenseAmount || 0;
    const cashShortMore = plExp - (plBCamt + plCash + plCheque + plCredit + plExpense);
    
    const currentCashDelta = cumulativeCashDeltaByDriver.get(driverId) || 0;
    cumulativeCashDeltaByDriver.set(driverId, currentCashDelta + cashShortMore);
  }

  const calculatedCumulativeMap = new Map(); // driverId -> cumulative RGB (boxes.pieces)
  const calculatedCashCumulativeMap = new Map(); // driverId -> cumulative cash short/more
  for (const did of cumulativeDriverIds) {
    const opening = openingCumulativeMap.get(did) || 0;
    const cumulativePieces = toSignedPieces(opening) + (cumulativeRgbPiecesByDriver.get(did) || 0);
    calculatedCumulativeMap.set(did, fromSignedPieces(cumulativePieces));

    const openingCash = openingCashMap.get(did) || 0;
    const cashDelta = cumulativeCashDeltaByDriver.get(did) || 0;
    calculatedCashCumulativeMap.set(did, openingCash + cashDelta);
  }
  
  // Group by driver
  const driverStatsMap = new Map();
  
  for (const collection of collections) {
    const driverId = collection.driverId?._id?.toString();
    if (!driverId) continue;
    
    const metrics = calculateCollectionMetrics(collection);
    
    // Initialize driver stats if not exists
    if (!driverStatsMap.has(driverId)) {
      driverStatsMap.set(driverId, {
        driverId,
        driverName: collection.driverId?.name || 'Unknown',
        driverPhone: collection.driverId?.phone || '',
        // RGB Stats
        totalLoaded: 0,
        totalSold: 0,
        totalReturned: 0,
        totalDayWiseShort: 0,
        latestCumulativeShort: 0,
        // Cash Stats
        totalExpectedCash: 0,
        totalCashCollected: 0,
        totalChequeCollected: 0,
        totalCreditGiven: 0,
        totalBillCancel: 0,
        totalCashShortMore: 0,
        cumulativeCashShortMore: 0,
        // Sale Details
        totalPicklistSale: 0,
        totalCounterSale: 0,
        netPicklistSale: 0,
        netCounterSale: 0,
        totalSaleAmount: 0,
        netTotalSale: 0,
        // Qty Details
        totalPicklistLoadedQty: 0,
        totalPicklistSellQty: 0,
        totalPicklistReturnQty: 0,
        totalCounterSaleItems: 0,
        totalBillCancelItems: 0,
        picklistBillCancelItems: 0,
        csBillCancelItems: 0,
        // Meta
        collectionsCount: 0,
        latestCollectionDate: null
      });
    }
    
    const stats = driverStatsMap.get(driverId);
    
    // RGB Stats
    if (metrics.rgb) {
      stats.totalLoaded += metrics.totalLoaded;
      stats.totalSold += metrics.sellQty;
      stats.totalReturned += metrics.actualReturn;
      stats.totalDayWiseShort += metrics.dayWiseShort;
    }
    
    // Cash Stats
    stats.totalExpectedCash += metrics.expectedCash;
    stats.totalCashCollected += metrics.cashCollected;
    stats.totalChequeCollected += metrics.chequeCollected;
    stats.totalCreditGiven += metrics.creditGiven;
    stats.totalBillCancel += metrics.billCancelAmount;
    stats.totalCashShortMore += metrics.cashShortMore;
    
    // Sale Details
    stats.totalPicklistSale += metrics.picklistSale;
    stats.totalCounterSale += metrics.counterSale;
    stats.netPicklistSale += metrics.netPicklistSale;
    stats.netCounterSale += metrics.netCounterSale;
    stats.totalSaleAmount += metrics.totalSaleAmount;
    stats.netTotalSale += metrics.netTotalSale;
    
    // Qty Details 
    stats.totalPicklistLoadedQty += metrics.picklistLoadedQty;
    stats.totalPicklistSellQty += metrics.picklistSellQty;
    stats.totalPicklistReturnQty += metrics.picklistReturnQty;
    stats.totalCounterSaleItems += metrics.counterSaleItemCount;
    stats.totalBillCancelItems += metrics.billCancelItemCount;
    stats.picklistBillCancelItems += metrics.picklistBillCancelQty;
    stats.csBillCancelItems += metrics.csBillCancelQty;
    
    stats.collectionsCount++;
    
    // Keep computed cumulative values from opening + signed day-wise arithmetic.
    if (!stats.latestCollectionDate || new Date(collection.collectionDate) > new Date(stats.latestCollectionDate)) {
      stats.latestCumulativeShort = calculatedCumulativeMap.get(driverId) || 0;
      stats.cumulativeCashShortMore = calculatedCashCumulativeMap.get(driverId) || 0;
      stats.latestCollectionDate = collection.collectionDate;
    }
  }

  // For multi-day ranges, totalDayWiseShort now holds the sum of all day-wise shorts
  // in the period (matching the monthly view behaviour). Previously this was nullified,
  // hiding useful period totals from the driver-wise table.
  
  // Convert map to array and sort by cumulative short (most short first)
  const driverStats = Array.from(driverStatsMap.values())
    .sort((a, b) => b.latestCumulativeShort - a.latestCumulativeShort);
  
  // Calculate totals
  const totals = driverStats.reduce((acc, driver) => ({
    // RGB Totals
    totalLoaded: acc.totalLoaded + driver.totalLoaded,
    totalSold: acc.totalSold + driver.totalSold,
    totalReturned: acc.totalReturned + driver.totalReturned,
    totalDayWiseShort: acc.totalDayWiseShort + driver.totalDayWiseShort,
    totalCumulativeShort: acc.totalCumulativeShort + driver.latestCumulativeShort,
    // Cash Totals
    totalExpectedCash: acc.totalExpectedCash + driver.totalExpectedCash,
    totalCashCollected: acc.totalCashCollected + driver.totalCashCollected,
    totalChequeCollected: acc.totalChequeCollected + driver.totalChequeCollected,
    totalCreditGiven: acc.totalCreditGiven + driver.totalCreditGiven,
    totalBillCancel: acc.totalBillCancel + driver.totalBillCancel,
    totalCashShortMore: acc.totalCashShortMore + driver.totalCashShortMore,
    // Sale Totals
    totalPicklistSale: acc.totalPicklistSale + driver.totalPicklistSale,
    totalCounterSale: acc.totalCounterSale + driver.totalCounterSale,
    netPicklistSale: acc.netPicklistSale + driver.netPicklistSale,
    netCounterSale: acc.netCounterSale + driver.netCounterSale,
    totalSaleAmount: acc.totalSaleAmount + driver.totalSaleAmount,
    netTotalSale: acc.netTotalSale + driver.netTotalSale,
    // Qty Totals
    totalPicklistLoadedQty: acc.totalPicklistLoadedQty + driver.totalPicklistLoadedQty,
    totalPicklistSellQty: acc.totalPicklistSellQty + driver.totalPicklistSellQty,
    totalPicklistReturnQty: acc.totalPicklistReturnQty + driver.totalPicklistReturnQty,
    totalCounterSaleItems: acc.totalCounterSaleItems + driver.totalCounterSaleItems,
    totalBillCancelItems: acc.totalBillCancelItems + driver.totalBillCancelItems,
    picklistBillCancelItems: acc.picklistBillCancelItems + driver.picklistBillCancelItems,
    csBillCancelItems: acc.csBillCancelItems + driver.csBillCancelItems
  }), { 
    totalLoaded: 0, totalSold: 0, totalReturned: 0, totalDayWiseShort: 0, totalCumulativeShort: 0,
    totalExpectedCash: 0, totalCashCollected: 0, totalChequeCollected: 0, totalCreditGiven: 0, totalBillCancel: 0, totalCashShortMore: 0,
    totalPicklistSale: 0, totalCounterSale: 0, netPicklistSale: 0, netCounterSale: 0, totalSaleAmount: 0, netTotalSale: 0,
    totalPicklistLoadedQty: 0, totalPicklistSellQty: 0, totalPicklistReturnQty: 0, totalCounterSaleItems: 0, totalBillCancelItems: 0,
    picklistBillCancelItems: 0, csBillCancelItems: 0
  });
  
  return {
    drivers: driverStats,
    totals,
    count: driverStats.length,
    isSingleDayFilter
  };
};

/**
 * Get Driver Monthly Stats
 * Returns per-driver, per-day RGB short/more and Cash short/more for a given month.
 * Used by the "Monthly View" tab in RGB Reconciliation admin page.
 */
export const getDriverMonthlyStats = async (year, month) => {
  // month is 1-indexed (1=Jan, 12=Dec)
  const monthStart = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const monthEnd = new Date(year, month, 0, 23, 59, 59, 999); // last day of month
  const daysInMonth = new Date(year, month, 0).getDate();

  // RGB quantities are in boxes.pieces (base-24 pieces), so signed arithmetic must be done in pieces.
  const toSignedPieces = (boxesPiecesValue) => {
    const n = Number(boxesPiecesValue || 0);
    if (!n) return 0;
    const sign = n < 0 ? -1 : 1;
    return sign * boxesPiecesToTotalPieces(Math.abs(n), 24);
  };
  const fromSignedPieces = (totalPieces) => {
    if (!totalPieces) return 0;
    return totalPieces >= 0
      ? totalPiecesToBoxesPieces(totalPieces, 24)
      : -totalPiecesToBoxesPieces(Math.abs(totalPieces), 24);
  };

  const getDayWiseRgbShort = (collection) => {
    const rgb = collection.rgbCalculation;
    if (!rgb) return 0;

    if (rgb.dayWiseShort !== undefined && rgb.dayWiseShort !== null) {
      return Number(rgb.dayWiseShort) || 0;
    }

    const sellQty = rgb.sellQty || 0;
    const actualReturn = (rgb.actualReturn !== undefined && rgb.actualReturn !== null && rgb.actualReturn !== 0)
      ? rgb.actualReturn
      : (collection.emptyBottlesReceived ?? 0);
    const soldPieces = boxesPiecesToTotalPieces(sellQty, 24);
    const returnedPieces = actualReturn < 0
      ? -boxesPiecesToTotalPieces(Math.abs(actualReturn), 24)
      : boxesPiecesToTotalPieces(actualReturn, 24);
    const diffPieces = soldPieces - returnedPieces;
    return diffPieces >= 0
      ? totalPiecesToBoxesPieces(diffPieces, 24)
      : -totalPiecesToBoxesPieces(Math.abs(diffPieces), 24);
  };

  // Keep monthly sales totals aligned with the signed Sale column in the
  // driver-wise report. Sales overrides are authoritative when present.
  const getSalesQtyTotal = (collection) => {
    const overrides = collection.salesQtyOverrides || {};
    const hasOverride = ['picklistSold', 'picklistBillCancel', 'counterSold', 'counterBillCancel']
      .some((key) => overrides[key] !== undefined && overrides[key] !== null);
    const nonCrateQty = (items = []) => (items || [])
      .filter(item => !/(crate|crt)|\bepc\b|rgb.*bot/i.test(String(item?.productName || item?.productCode || '')))
      .reduce((sum, item) => sum + (Number(item?.quantity) || 0), 0);

    const picklistSoldSource = Number(collection.driverLoadId?.pickListTotals?.totalSellQty || 0);
    const counterSoldSource = Number(
      collection.driverLoadId?.counterSalesTotals?.totalItems ??
      collection.counterSalesCollection?.orders?.reduce((sum, order) => sum + (order?.items?.length || 0), 0) ??
      0
    );
    const picklistBillCancelItems = collection.picklistCollection?.billCancelItems || [];
    const counterBillCancelItems = collection.counterSalesCollection?.billCancelItems || [];
    const topLevelBillCancelItems = collection.billCancelItems || [];
    const picklistBillCancelSource = (picklistBillCancelItems.length > 0 || counterBillCancelItems.length > 0)
      ? nonCrateQty(picklistBillCancelItems)
      : nonCrateQty(topLevelBillCancelItems);
    const counterBillCancelSource = (picklistBillCancelItems.length > 0 || counterBillCancelItems.length > 0)
      ? nonCrateQty(counterBillCancelItems)
      : 0;

    const picklistSold = picklistSoldSource > 0
      ? picklistSoldSource
      : (hasOverride ? Number(overrides.picklistSold) || 0 : picklistSoldSource);
    const counterSold = counterSoldSource > 0
      ? counterSoldSource
      : (hasOverride ? Number(overrides.counterSold) || 0 : counterSoldSource);
    const picklistBillCancel = hasOverride
      ? Number(overrides.picklistBillCancel) || 0
      : picklistBillCancelSource;
    const counterBillCancel = hasOverride
      ? Number(overrides.counterBillCancel) || 0
      : counterBillCancelSource;

    return {
      picklist: picklistSold - picklistBillCancel,
      counter: counterSold - counterBillCancel,
      total: (picklistSold - picklistBillCancel) + (counterSold - counterBillCancel)
    };
  };

  const getCashShortMore = (collection) => {
    const plExp = collection.picklistCollection?.expectedAmount || 0;
    const plCash = collection.picklistCollection?.cashCollection?.totalCash || 0;
    const plCheque = collection.picklistCollection?.chequeAmount || 0;
    const plCredit = collection.picklistCollection?.creditAmount || 0;
    const plBCamt = collection.picklistCollection?.totalBillCancelAmount || collection.picklistCollection?.billCancelAmount || 0;
    const plExpense = collection.commonCollection?.dailyExpenseAmount || collection.dailyExpenseAmount || 0;
    return plExp - (plBCamt + plCash + plCheque + plCredit + plExpense);
  };

  // Fetch the month's collections
  const collections = await CashCollection.find({
    segregationStatus: 'Fully Segregated',
    collectionDate: { $gte: monthStart, $lte: monthEnd }
  })
    .populate('driverId', 'name phone')
    .populate('driverLoadId', 'pickListTotals counterSalesTotals')
    .sort({ collectionDate: 1 })
    .lean();

  // Include previous-month drivers too so opening totals carry forward exactly month-to-month.
  const prevMonthStart = new Date(year, month - 2, 1, 0, 0, 0, 0);
  const prevMonthEnd = new Date(year, month - 1, 0, 23, 59, 59, 999);

  const prevMonthCollections = await CashCollection.find({
    segregationStatus: 'Fully Segregated',
    collectionDate: { $gte: prevMonthStart, $lte: prevMonthEnd }
  })
    .populate('driverId', 'name phone')
    .sort({ collectionDate: 1 })
    .lean();

  const monthDriverIds = [...new Set(collections.map(c => c.driverId?._id?.toString()).filter(Boolean))];
  const prevMonthDriverIds = [...new Set(prevMonthCollections.map(c => c.driverId?._id?.toString()).filter(Boolean))];
  const driverIds = [...new Set([...monthDriverIds, ...prevMonthDriverIds])];

  const driverInfoMap = new Map(); // driverId -> { driverName, driverPhone }
  for (const c of prevMonthCollections) {
    const did = c.driverId?._id?.toString();
    if (!did || driverInfoMap.has(did)) continue;
    driverInfoMap.set(did, {
      driverName: c.driverId?.name || 'Unknown',
      driverPhone: c.driverId?.phone || ''
    });
  }
  for (const c of collections) {
    const did = c.driverId?._id?.toString();
    if (!did) continue;
    driverInfoMap.set(did, {
      driverName: c.driverId?.name || 'Unknown',
      driverPhone: c.driverId?.phone || ''
    });
  }

  // Build true opening cumulative values using all records before this month.
  // This guarantees carry-forward correctness: previous month closing = current month opening.
  const openingCumulativeMap = {}; // driverId -> { cumulativeRGB, cumulativeCash }
  if (driverIds.length > 0) {
    const prevCollections = await CashCollection.find({
      segregationStatus: 'Fully Segregated',
      collectionDate: { $lt: monthStart },
      driverId: { $in: driverIds }
    })
      .sort({ collectionDate: 1 })
      .select('driverId rgbCalculation emptyBottlesReceived commonCollection picklistCollection dailyExpenseAmount')
      .lean();

    const openingRgbPiecesMap = {};

    for (const pc of prevCollections) {
      const did = pc.driverId?.toString();
      if (!did) continue;

      if (!openingCumulativeMap[did]) {
        openingCumulativeMap[did] = { cumulativeRGB: 0, cumulativeCash: 0 };
        openingRgbPiecesMap[did] = 0;
      }

      openingRgbPiecesMap[did] += toSignedPieces(getDayWiseRgbShort(pc));
      openingCumulativeMap[did].cumulativeCash += getCashShortMore(pc);
    }

    for (const did of Object.keys(openingCumulativeMap)) {
      openingCumulativeMap[did].cumulativeRGB = fromSignedPieces(openingRgbPiecesMap[did] || 0);
    }
  }

  // Organize data: driverId -> day -> { dayWiseShort, cashShortMore }
  const driverDayMap = new Map(); // driverId -> { name, phone, days: { dayNum: { rgb, cash } } }

  // Pre-initialize all relevant drivers so previous-month drivers are preserved in current month view.
  for (const driverId of driverIds) {
    const info = driverInfoMap.get(driverId) || { driverName: 'Unknown', driverPhone: '' };
    driverDayMap.set(driverId, {
      driverId,
      driverName: info.driverName,
      driverPhone: info.driverPhone,
      days: {}
    });
  }

  for (const col of collections) {
    const driverId = col.driverId?._id?.toString();
    if (!driverId) continue;

    const entry = driverDayMap.get(driverId);
    const dayNum = new Date(col.collectionDate).getDate();
    const dayWiseShort = getDayWiseRgbShort(col);
    const cashShortMore = getCashShortMore(col);

    // If multiple collections on same day, sum them
    if (!entry.days[dayNum]) {
      entry.days[dayNum] = { rgb: 0, cash: 0, sales: 0, salesPicklist: 0, salesCounter: 0 };
    }
    entry.days[dayNum].rgb = fromSignedPieces(
      toSignedPieces(entry.days[dayNum].rgb) + toSignedPieces(dayWiseShort)
    );
    entry.days[dayNum].cash += cashShortMore;
    const salesQty = getSalesQtyTotal(col);
    entry.days[dayNum].salesPicklist += salesQty.picklist;
    entry.days[dayNum].salesCounter += salesQty.counter;
    entry.days[dayNum].sales += salesQty.total;
  }

  // Build final driver array with monthly totals and cumulative
  const drivers = [];
  for (const [driverId, data] of driverDayMap.entries()) {
    const opening = openingCumulativeMap[driverId] || { cumulativeRGB: 0, cumulativeCash: 0 };

    let monthlyRGBPieces = 0;
    let monthlyCashTotal = 0;
    let monthlyPicklistSalesTotal = 0;
    let monthlyCounterSalesTotal = 0;
    let monthlySalesTotal = 0;
    for (const day of Object.values(data.days)) {
      monthlyRGBPieces += toSignedPieces(day.rgb);
      monthlyCashTotal += day.cash;
      monthlyPicklistSalesTotal += day.salesPicklist || 0;
      monthlyCounterSalesTotal += day.salesCounter || 0;
      monthlySalesTotal += day.sales || 0;
    }
    const monthlyRGBTotal = fromSignedPieces(monthlyRGBPieces);

    const closingRGBCumulative = fromSignedPieces(
      toSignedPieces(opening.cumulativeRGB) + monthlyRGBPieces
    );

    drivers.push({
      driverId,
      driverName: data.driverName,
      driverPhone: data.driverPhone,
      openingRGBCumulative: opening.cumulativeRGB,
      openingCashCumulative: opening.cumulativeCash,
      closingRGBCumulative,
      closingCashCumulative: opening.cumulativeCash + monthlyCashTotal,
      monthlyRGBTotal,
      monthlyCashTotal,
      monthlyPicklistSalesTotal,
      monthlyCounterSalesTotal,
      monthlySalesTotal,
      days: data.days,
    });
  }

  // Sort by driver name
  drivers.sort((a, b) => a.driverName.localeCompare(b.driverName));

  return { drivers, daysInMonth, year, month };
};

/**
 * Get Invoice-wise Credit Report for Driver
 * Shows all invoices with credit for this driver with payment ledger
 * Format matches client's Excel report
 */
export const getDriverInvoiceCreditReport = async (driverId, filters = {}) => {
  const { startDate, endDate, outletName } = filters;

  // Import CreditLedger for payment history
  const CreditLedger = (await import('../models/CreditLedger.js')).default;

  // Build date query
  const dateQuery = {};
  if (startDate) {
    dateQuery.$gte = getLocalStartOfDay(startDate);
  }
  if (endDate) {
    dateQuery.$lte = getLocalEndOfDay(endDate);
  }

  const query = { driverId };
  
  if (Object.keys(dateQuery).length > 0) {
    query.collectionDate = dateQuery;
  }

  // Get all collections for this driver
  const collections = await CashCollection.find(query)
    .populate('driverLoadId', 'loadNumber scheduledDate')
    .populate('pickListId', 'pickListNumber')
    .sort({ collectionDate: -1 })
    .lean();  // OPTIMIZATION: Use lean() for read-only queries

  // Collect all invoices with credit
  const invoiceMap = new Map();
  const legacyMergeKeyMap = new Map(); // Tracks rows that old merge logic would collapse
  
  for (const collection of collections) {
    const collectionDate = collection.collectionDate;
    const dateStr = collectionDate.toLocaleDateString('en-IN', { 
      day: '2-digit', 
      month: '2-digit', 
      year: 'numeric' 
    });
    
    // Process credit allocations (admin-bifurcated credits)
    const creditAllocations = collection.creditAllocations || [];
    
    for (const alloc of creditAllocations) {
      const creditAmount = alloc.creditAmount || 0;
      if (creditAmount <= 0) continue;
      
      const invoiceNumber = alloc.invoiceNumber || alloc.billReference?.billNumber || alloc.billNumber || 'N/A';
      const shopName = alloc.shopName || 'Unknown';
      const legacyMergeKey = `${invoiceNumber}_${shopName}`;
      const legacyRows = legacyMergeKeyMap.get(legacyMergeKey) || [];
      legacyRows.push({
        source: 'creditAllocation',
        collectionId: collection._id,
        allocationId: alloc._id,
        invoiceNumber,
        outletName: shopName,
        amount: creditAmount
      });
      legacyMergeKeyMap.set(legacyMergeKey, legacyRows);

      // Keep each credit allocation as its own row so no entry is silently merged/dropped.
      const key = `CA_${collection._id}_${alloc._id?.toString() || legacyRows.length}`;
      
      if (!invoiceMap.has(key)) {
        invoiceMap.set(key, {
          invoiceNumber,
          outletName: shopName,
          customerId: alloc.shopId || null,
          outletPhone: alloc.shopPhone || '',
          outletType: alloc.shopType || 'Retailer',
          invoiceDate: dateStr,
          invoiceAmount: creditAmount,
          creditReceivedAmount: alloc.receivedAmount || 0,
          creditReceivedDate: alloc.receivedDate ? new Date(alloc.receivedDate).toLocaleDateString('en-IN') : '',
          balanceAmount: creditAmount - (alloc.receivedAmount || 0),
          remarks: alloc.remarks || '',
          salesmanName: '', // Will be populated from driver
          managersName: '',
          distName: 'Mahavir',
          payments: [], // Payment history
          collectionId: collection._id
        });
      }
    }
    
    // Process counter sales credits
    const counterOrders = collection.counterSalesCollection?.orders || [];
    for (const order of counterOrders) {
      const creditAmount = order.creditAmount || 0;
      if (creditAmount <= 0) continue;
      
      const invoiceNumber = order.orderNumber || `CS-${order._id}`;
      const shopName = order.customerName || 'Counter Sale';
      const legacyMergeKey = `${invoiceNumber}_${shopName}`;
      const legacyRows = legacyMergeKeyMap.get(legacyMergeKey) || [];
      legacyRows.push({
        source: 'counterSaleCredit',
        collectionId: collection._id,
        orderId: order._id,
        invoiceNumber,
        outletName: shopName,
        amount: creditAmount
      });
      legacyMergeKeyMap.set(legacyMergeKey, legacyRows);

      const key = `CS_${collection._id}_${order._id?.toString() || legacyRows.length}`;
      
      if (!invoiceMap.has(key)) {
        invoiceMap.set(key, {
          invoiceNumber,
          outletName: shopName,
          customerId: order.customerId || null,
          outletPhone: order.customerPhone || '',
          outletType: 'Counter Sale',
          invoiceDate: dateStr,
          invoiceAmount: creditAmount,
          creditReceivedAmount: 0,
          creditReceivedDate: '',
          balanceAmount: creditAmount,
          remarks: 'Counter Sale Credit',
          salesmanName: '',
          managersName: '',
          distName: 'Mahavir',
          payments: [],
          collectionId: collection._id
        });
      }
    }
  }

  // Get payment history from CreditLedger for each invoice
  const invoices = Array.from(invoiceMap.values());
  
  for (const invoice of invoices) {
    if (invoice.invoiceNumber && invoice.invoiceNumber !== 'N/A') {
      try {
        const ledgerQuery = {
          invoiceNumber: invoice.invoiceNumber
        };

        // Scope by customer when available to avoid mixing payments from same invoice number used elsewhere.
        if (invoice.customerId) {
          ledgerQuery.customerId = invoice.customerId;
        } else if (invoice.outletName) {
          ledgerQuery.customerName = invoice.outletName;
        }

        const ledgerEntries = await CreditLedger.find(ledgerQuery).sort({ createdAt: -1 });
        
        invoice.payments = ledgerEntries.map(entry => ({
          date: entry.createdAt.toLocaleDateString('en-IN'),
          type: entry.transactionType,
          amount: Math.abs(entry.amount),
          mode: entry.paymentMode || '',
          remarks: entry.remarks || ''
        }));
        
        // Recalculate from ledger
        const totalReceived = ledgerEntries
          .filter(e => e.transactionType === 'CREDIT_RECEIVED')
          .reduce((sum, e) => sum + Math.abs(e.amount), 0);
        
        const bounces = ledgerEntries
          .filter(e => e.transactionType === 'CHEQUE_BOUNCE')
          .reduce((sum, e) => sum + Math.abs(e.amount), 0);
        
        invoice.creditReceivedAmount = totalReceived - bounces;
        invoice.balanceAmount = invoice.invoiceAmount - invoice.creditReceivedAmount;
        
        // Get last payment date
        const lastPayment = ledgerEntries.find(e => e.transactionType === 'CREDIT_RECEIVED');
        if (lastPayment) {
          invoice.creditReceivedDate = lastPayment.createdAt.toLocaleDateString('en-IN');
        }
      } catch (err) {
        console.log(`No ledger entries for ${invoice.invoiceNumber}`);
      }
    }
  }

  // Filter by outlet name if provided
  let filteredInvoices = invoices;
  if (outletName) {
    const searchLower = outletName.toLowerCase();
    filteredInvoices = invoices.filter(inv => 
      inv.outletName.toLowerCase().includes(searchLower)
    );
  }

  // Sort by balance amount descending (highest pending first)
  filteredInvoices.sort((a, b) => b.balanceAmount - a.balanceAmount);

  // Rows where old logic (invoiceNumber + outletName merge) would have collapsed multiple entries.
  const affectedEntries = Array.from(legacyMergeKeyMap.entries())
    .filter(([, rows]) => rows.length > 1)
    .map(([legacyKey, rows]) => ({ legacyKey, count: rows.length, rows }));

  // Group by outlet for summary
  const outletSummary = {};
  for (const inv of filteredInvoices) {
    const outletKey = inv.outletName;
    if (!outletSummary[outletKey]) {
      outletSummary[outletKey] = {
        outletName: inv.outletName,
        outletPhone: inv.outletPhone,
        outletType: inv.outletType,
        totalInvoiceAmount: 0,
        totalCreditReceived: 0,
        totalBalance: 0,
        invoiceCount: 0
      };
    }
    outletSummary[outletKey].totalInvoiceAmount += inv.invoiceAmount;
    outletSummary[outletKey].totalCreditReceived += inv.creditReceivedAmount;
    outletSummary[outletKey].totalBalance += inv.balanceAmount;
    outletSummary[outletKey].invoiceCount++;
  }

  // Calculate totals
  const totals = filteredInvoices.reduce((acc, inv) => ({
    totalInvoiceAmount: acc.totalInvoiceAmount + inv.invoiceAmount,
    totalCreditReceived: acc.totalCreditReceived + inv.creditReceivedAmount,
    totalBalance: acc.totalBalance + inv.balanceAmount
  }), { totalInvoiceAmount: 0, totalCreditReceived: 0, totalBalance: 0 });

  return {
    invoices: filteredInvoices,
    outletSummary: Object.values(outletSummary).sort((a, b) => b.totalBalance - a.totalBalance),
    totals,
    count: filteredInvoices.length,
    outletCount: Object.keys(outletSummary).length,
    affectedEntries
  };
};

/**
 * Allocate bill cancellation for counter sales orders
 * This is used when a driver reports partial bill cancellation
 * The cancellation amount reduces the credit outstanding for that specific bill
 * @param {ObjectId} collectionId - Cash collection ID
 * @param {Array} allocations - Array of { orderId, billNumber, customerName, amount }
 * @param {ObjectId} userId - User making the allocation
 */
export const allocateBillCancellation = async (collectionId, allocations, userId) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Find the cash collection
    const collection = await CashCollection.findById(collectionId).session(session);
    if (!collection) {
      throw new Error('Cash collection not found');
    }

    // Validate this is a finalized collection
    if (collection.status !== 'finalized') {
      throw new Error('Can only allocate bill cancellation on finalized collections');
    }

    // Ensure counterSalesCollection exists
    if (!collection.counterSalesCollection) {
      throw new Error('No counter sales data in this collection');
    }

    const results = [];

    for (const allocation of allocations) {
      const { orderId, billNumber, customerName, amount, customerPhone, customerType } = allocation;

      // Validate amount
      if (!amount || amount <= 0) {
        results.push({
          orderId,
          billNumber,
          success: false,
          error: 'Invalid amount'
        });
        continue;
      }

      // Find the order in counterSalesCollection.orders
      const orderIndex = collection.counterSalesCollection.orders.findIndex(
        order => order._id?.toString() === orderId || order.billNumber === billNumber
      );

      if (orderIndex === -1) {
        results.push({
          orderId,
          billNumber,
          success: false,
          error: 'Order not found in collection'
        });
        continue;
      }

      const order = collection.counterSalesCollection.orders[orderIndex];

      // Initialize billCancelItems if not present
      if (!order.billCancelItems) {
        order.billCancelItems = [];
      }

      // Add the cancellation
      order.billCancelItems.push({
        amount,
        cancelledAt: new Date(),
        cancelledBy: userId,
        reason: 'Bill Cancellation via Collection Details'
      });

      // Update totalBillCancelAmount
      order.totalBillCancelAmount = (order.totalBillCancelAmount || 0) + amount;

      // Update in array
      collection.counterSalesCollection.orders[orderIndex] = order;

      // Process the bill cancellation for credit management
      try {
        await creditManagementService.processBillCancellation({
          billNumber,
          amount,
          customerName,
          customerPhone,
          customerType: customerType || 'Counter Sale',
          collectionId,
          orderId: order._id
        }, userId, session);

        results.push({
          orderId,
          billNumber,
          customerName,
          amount,
          success: true
        });
      } catch (creditError) {
        console.error('Error processing bill cancellation for credit:', creditError);
        results.push({
          orderId,
          billNumber,
          success: false,
          error: creditError.message
        });
      }
    }

    // Recalculate counter sales totals
    let totalBillCancel = 0;
    for (const order of collection.counterSalesCollection.orders) {
      totalBillCancel += order.totalBillCancelAmount || 0;
    }
    collection.counterSalesCollection.totalBillCancelAmount = totalBillCancel;

    // Initialize billCancellationAllocations if not present
    if (!collection.billCancellationAllocations) {
      collection.billCancellationAllocations = [];
    }

    // Add allocations to the collection record
    const successfulAllocations = results.filter(r => r.success);
    collection.billCancellationAllocations.push({
      allocatedAt: new Date(),
      allocatedBy: userId,
      items: successfulAllocations.map(a => ({
        orderId: a.orderId,
        billNumber: a.billNumber,
        customerName: a.customerName,
        amount: a.amount
      }))
    });

    // Mark as modified
    collection.markModified('counterSalesCollection');
    collection.markModified('billCancellationAllocations');

    await collection.save({ session });

    await session.commitTransaction();
    session.endSession();

    return {
      success: true,
      results,
      totalAllocated: successfulAllocations.reduce((sum, a) => sum + a.amount, 0),
      failedCount: results.filter(r => !r.success).length,
      successCount: successfulAllocations.length
    };

  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error('Error in allocateBillCancellation:', error);
    throw error;
  }
};

/**
 * Record counter sale cash payment with denominations
 * Creates or updates a CashCollection record with counter sale payment
 * @param {Object} paymentData - Payment data including denominations
 * @param {ObjectId} userId - User making the payment
 */
export const recordCounterSaleCashPayment = async (paymentData, userId) => {
  const {
    orderId,
    orderNumber,
    customerName,
    customerPhone,
    customerType,
    amount,
    denominations,
    notes
  } = paymentData;

  console.log('📝 Recording counter sale cash payment with denominations:', {
    orderId,
    orderNumber,
    amount,
    denominationsCount: denominations?.length
  });

  try {
    // Get today's date for collection
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Find or create a counter sale cash collection for today
    // We use a special "counter-sale-admin" driver ID or create a generic collection
    let collection = await CashCollection.findOne({
      collectionDate: { $gte: today, $lt: tomorrow },
      'counterSalesCollection.orders.counterSaleOrderId': orderId
    });

    // If no existing collection with this order, find today's counter sale collection or create new
    if (!collection) {
      collection = await CashCollection.findOne({
        collectionDate: { $gte: today, $lt: tomorrow },
        isCounterSaleCollection: true
      });
    }

    // Calculate denomination total
    let denominationTotal = 0;
    const denominationArray = [];
    
    if (denominations && typeof denominations === 'object') {
      // Convert denominations object to array format
      // Schema requires: noteValue, noteCount, totalValue
      const denomMap = {
        'note2000': 2000,
        'note500': 500,
        'note200': 200,
        'note100': 100,
        'note50': 50,
        'note20': 20,
        'note10': 10
      };

      for (const [key, count] of Object.entries(denominations)) {
        if (count > 0 && denomMap[key]) {
          const value = denomMap[key];
          // Only add notes (10-2000) to denomination array
          if ([10, 20, 50, 100, 200, 500, 2000].includes(value)) {
            denominationTotal += value * count;
            denominationArray.push({
              noteValue: value,
              noteCount: count,
              totalValue: value * count
            });
          }
        }
      }
    }

    // Calculate coins total - now uses single 'coins' field (total amount, not counts)
    // Support both old format (coin10, coin5, coin2, coin1 counts) and new format (coins = total amount)
    let coinsTotal = 0;
    if (denominations) {
      if (denominations.coins !== undefined) {
        // New format: coins is already the total amount
        coinsTotal = parseFloat(denominations.coins) || 0;
      } else {
        // Old format fallback: individual coin counts (for backward compatibility)
        coinsTotal = 
          (denominations.coin10 || 0) * 10 + 
          (denominations.coin5 || 0) * 5 + 
          (denominations.coin2 || 0) * 2 + 
          (denominations.coin1 || 0) * 1;
      }
      // Add coins to denomination total
      denominationTotal += coinsTotal;
    }

    if (!collection) {
      // Create a new counter sale collection
      // We need a driver - use the first available (check isActive first, then fallback to any)
      let driver = await Driver.findOne({ isActive: true }).sort({ name: 1 });
      
      // Fallback: If no isActive driver found, get any driver (isActive may not be set)
      if (!driver) {
        driver = await Driver.findOne().sort({ name: 1 });
      }
      
      if (!driver) {
        throw new Error('No driver found to associate counter sale collection');
      }

      collection = new CashCollection({
        driverId: driver._id,
        collectionDate: today,
        isCounterSaleCollection: true,
        status: 'Submitted',
        counterSalesCollection: {
          orders: [{
            counterSaleOrderId: orderId,
            orderNumber,
            customerName,
            customerPhone,
            customerType,
            expectedAmount: amount,
            cashCollection: {
              denominations: denominationArray,
              coins: coinsTotal,
              totalCash: denominationTotal > 0 ? denominationTotal : amount,
              collectedAt: new Date()
            },
            totalCollected: amount,
            notes,
            submittedAt: new Date()
          }],
          totalExpected: amount,
          totalCashCollected: denominationTotal > 0 ? denominationTotal : amount,
          totalCollected: amount,
          notes,
          submittedAt: new Date()
        },
        // Grand totals
        totalCashCollected: denominationTotal > 0 ? denominationTotal : amount,
        totalCollected: amount,
        grandTotals: {
          totalExpected: amount,
          totalCashCollected: denominationTotal > 0 ? denominationTotal : amount,
          totalCollected: amount,
          counterSalesAmount: amount
        },
        submittedBy: userId,
        submittedAt: new Date()
      });

      await collection.save();
      console.log('✅ Created new counter sale cash collection:', collection._id);

    } else {
      // Update existing collection - ensure it's marked as counter sale collection
      collection.isCounterSaleCollection = true;
      
      if (!collection.counterSalesCollection) {
        collection.counterSalesCollection = {
          orders: [],
          totalExpected: 0,
          totalCashCollected: 0,
          totalCollected: 0
        };
      }

      // Check if this order already exists in the collection
      const existingOrderIndex = collection.counterSalesCollection.orders.findIndex(
        o => o.counterSaleOrderId?.toString() === orderId.toString()
      );

      if (existingOrderIndex >= 0) {
        // Update existing order entry
        const existingOrder = collection.counterSalesCollection.orders[existingOrderIndex];
        
        // Add to existing cash collection
        if (!existingOrder.cashCollection) {
          existingOrder.cashCollection = {
            denominations: [],
            coins: 0,
            totalCash: 0
          };
        }

        // Merge denominations - using correct field names: noteValue, noteCount, totalValue
        for (const newDenom of denominationArray) {
          const existingDenom = existingOrder.cashCollection.denominations.find(
            d => d.noteValue === newDenom.noteValue
          );
          if (existingDenom) {
            existingDenom.noteCount += newDenom.noteCount;
            existingDenom.totalValue += newDenom.totalValue;
          } else {
            existingOrder.cashCollection.denominations.push(newDenom);
          }
        }

        existingOrder.cashCollection.coins += coinsTotal;
        existingOrder.cashCollection.totalCash += (denominationTotal > 0 ? denominationTotal : amount);
        existingOrder.cashCollection.collectedAt = new Date();
        existingOrder.totalCollected += amount;

        collection.counterSalesCollection.orders[existingOrderIndex] = existingOrder;
      } else {
        // Add new order entry
        collection.counterSalesCollection.orders.push({
          counterSaleOrderId: orderId,
          orderNumber,
          customerName,
          customerPhone,
          customerType,
          expectedAmount: amount,
          cashCollection: {
            denominations: denominationArray,
            coins: coinsTotal,
            totalCash: denominationTotal > 0 ? denominationTotal : amount,
            collectedAt: new Date()
          },
          totalCollected: amount,
          notes,
          submittedAt: new Date()
        });
      }

      // Recalculate totals
      let totalCashCollected = 0;
      let totalExpected = 0;
      let totalCollected = 0;

      for (const order of collection.counterSalesCollection.orders) {
        totalCashCollected += order.cashCollection?.totalCash || 0;
        totalExpected += order.expectedAmount || 0;
        totalCollected += order.totalCollected || 0;
      }

      collection.counterSalesCollection.totalCashCollected = totalCashCollected;
      collection.counterSalesCollection.totalExpected = totalExpected;
      collection.counterSalesCollection.totalCollected = totalCollected;

      // Update grand totals
      collection.totalCashCollected = (collection.totalCashCollected || 0) + (denominationTotal > 0 ? denominationTotal : amount);
      collection.totalCollected = (collection.totalCollected || 0) + amount;

      if (!collection.grandTotals) {
        collection.grandTotals = {};
      }
      collection.grandTotals.totalCashCollected = (collection.grandTotals.totalCashCollected || 0) + (denominationTotal > 0 ? denominationTotal : amount);
      collection.grandTotals.totalCollected = (collection.grandTotals.totalCollected || 0) + amount;
      collection.grandTotals.counterSalesAmount = (collection.grandTotals.counterSalesAmount || 0) + amount;

      collection.markModified('counterSalesCollection');
      collection.markModified('grandTotals');

      await collection.save();
      console.log('✅ Updated counter sale cash collection:', collection._id);
    }

    return {
      success: true,
      collectionId: collection._id,
      message: 'Counter sale cash payment recorded successfully',
      denominationTotal,
      denominationsRecorded: denominationArray.length > 0
    };

  } catch (error) {
    console.error('❌ Error recording counter sale cash payment:', error);
    throw error;
  }
};

/**
 * Save a denomination adjustment
 * Validates that new total matches old total, then stores the adjustment
 */
export const saveDenominationAdjustment = async ({ adjustedByName, adjustedByUserId, before, after, remarks, adjustmentDate }) => {
  // Validate totals match
  const beforeTotal = before.denominations.reduce((sum, d) => sum + d.noteValue * d.noteCount, 0) + (before.coins || 0);
  const afterTotal = after.denominations.reduce((sum, d) => sum + d.noteValue * d.noteCount, 0) + (after.coins || 0);

  if (beforeTotal !== afterTotal) {
    throw new Error(`Total mismatch: before ₹${beforeTotal} ≠ after ₹${afterTotal}. Denominations must sum to the same total.`);
  }

  const adjustment = await DenominationAdjustment.create({
    adjustmentDate: adjustmentDate || new Date(),
    adjustedByName,
    adjustedByUserId,
    before: { ...before, total: beforeTotal },
    after: { ...after, total: afterTotal },
    remarks: remarks || ''
  });

  console.log(`✅ Denomination adjustment saved by ${adjustedByName}: ₹${beforeTotal}`);
  return adjustment;
};

/**
 * Get denomination adjustment history
 */
export const getDenominationAdjustments = async (filters = {}) => {
  const query = {};
  if (filters.startDate || filters.endDate) {
    query.adjustmentDate = {};
    if (filters.startDate) query.adjustmentDate.$gte = new Date(filters.startDate);
    if (filters.endDate) {
      const endD = new Date(filters.endDate);
      endD.setHours(23, 59, 59, 999);
      query.adjustmentDate.$lte = endD;
    }
  }
  return DenominationAdjustment.find(query).sort({ createdAt: -1 }).limit(50);
};

/**
 * Get driver's available credit for non-premium stores
 * creditLimit (from Driver model) - outstanding non-premium credit = available credit
 * Outstanding = sum of (creditAmount - receivedAmount) for non-premium store allocations
 * Also accounts for creditReceived allocations that reduce outstanding
 */
export const getDriverAvailableCredit = async (driverId) => {
  // Get driver with creditLimit
  const driver = await Driver.findById(driverId).select('name creditLimit');
  if (!driver) {
    throw new Error('Driver not found');
  }

  const creditLimit = driver.creditLimit || 0;
  
  // If creditLimit is 0, it means unlimited
  if (creditLimit === 0) {
    return {
      driverName: driver.name,
      creditLimit: 0,
      isUnlimited: true,
      totalNonPremiumOutstanding: 0,
      availableCredit: Infinity,
      details: []
    };
  }

  // Get all premium retailer IDs for filtering
  const premiumRetailers = await Retailer.find({ isPremium: true }).select('_id').lean();
  const premiumIds = new Set(premiumRetailers.map(r => r._id.toString()));

  // Find all collections for this driver that have credit allocations with outstanding balance
  const collections = await CashCollection.find({
    driverId: driverId,
    isCancelled: { $ne: true }
  }).select('creditAllocations creditReceivedAllocations collectionDate').lean();

  let totalNonPremiumOutstanding = 0;
  const details = [];

  for (const coll of collections) {
    // Sum credit allocations (credit given to stores)
    if (coll.creditAllocations && coll.creditAllocations.length > 0) {
      for (const alloc of coll.creditAllocations) {
        // Skip premium stores
        if (alloc.shopId && premiumIds.has(alloc.shopId.toString())) continue;
        
        const balance = (alloc.creditAmount || 0) - (alloc.receivedAmount || 0);
        if (balance > 0) {
          totalNonPremiumOutstanding += balance;
          details.push({
            shopName: alloc.shopName,
            creditAmount: alloc.creditAmount || 0,
            receivedAmount: alloc.receivedAmount || 0,
            balance,
            date: coll.collectionDate
          });
        }
      }
    }
  }

  const availableCredit = creditLimit - totalNonPremiumOutstanding;

  return {
    driverName: driver.name,
    creditLimit,
    isUnlimited: false,
    totalNonPremiumOutstanding,
    availableCredit: Math.max(0, availableCredit),
    details
  };
};
