import mongoose from 'mongoose';
import CashCollection from '../models/CashCollection.js';
import DriverDispatch from '../models/DriverDispatch.js';
import DriverLoad from '../models/DriverLoad.js';
import Driver from '../models/Driver.js';
import ChequeManagement from '../models/ChequeManagement.js';
import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';
import Expense from '../models/Expense.js';
import * as cashManagementService from './cashManagementService.js';
import * as creditManagementService from './creditManagementService.js';
import { createLedgerEntry } from './creditLedgerService.js';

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
    emptyBottlesReceived: emptyBottlesReceived || commonCollection?.emptyBottlesReceived || 0,
    returnedFullCrates: returnedFullCrates || 0,
    returnedEmptyCrates: returnedEmptyCrates || 0,
    // NEW FIELDS - Bill Cancel Items
    billCancelItems: billCancelItems || [],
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
    
    // NEW V2 SCHEMA - Dispatch Type Specific Collections
    dispatchType: dispatchType || 'Combined',
    picklistCollection: picklistCollection || undefined,
    manualProductsCollection: manualProductsCollection || undefined,
    counterSalesCollection: counterSalesCollection || undefined,
    
    // COMMON COLLECTION - Credit/Bounce Received, Bottles, Expenses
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
  
  // DIFF AMOUNT FORMULA: Expected - (Cash + Cheque + Credit + BillCancel + DailyExpense)
  // Driver accounts for: money collected + credit given + bill cancel items + daily expenses
  const totalAccountedFor = totalCash + totalCheque + totalCredit + billCancel + dailyExpenseForCalc;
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
    diffAmount
  };
  
  console.log('💰 DIFF Amount Calculated:', {
    expectedCollection,
    totalCash,
    totalCheque,
    totalCredit,
    billCancel,
    dailyExpense: dailyExpenseForCalc,
    diffAmount: diffAmount >= 0 ? `+${diffAmount} EXTRA` : `${diffAmount} SHORT`
  });
  
  // ========== NEW: CALCULATE SEPARATELY FOR EACH SECTION ==========
  // PICKLIST CALCULATION
  if (picklistCollection && driverLoad) {
    const picklistExpected = parseFloat(driverLoad.pickListTotals?.totalCollected || driverLoad.pickListTotals?.totalMrpValue || 0);
    const picklistCash = parseFloat(picklistCollection.cashCollection?.totalCashCollected || 0);
    const picklistCheque = parseFloat(picklistCollection.chequeCollection?.totalChequeReceived || 0);
    const picklistCredit = parseFloat(picklistCollection.creditCollection?.totalCreditGiven || 0);
    const picklistBillCancel = parseFloat(totalBillCancelAmount || 0);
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
  
  // ========== NEW: CALCULATE RGB SHORT MORE ==========
  if (driverLoad && driverLoad.pickListItems) {
    // Extract RGB items from picklist
    const rgbItems = driverLoad.pickListItems.filter(item => item.isRgb === true);
    const totalRGBLoaded = rgbItems.reduce((sum, item) => sum + (item.loQty || 0), 0);
    const sellQty = rgbItems.reduce((sum, item) => sum + (item.sellQty || 0), 0);
    
    // actualReturn = sellQty (driver returns empties equal to sold)
    const actualReturn = sellQty;
    
    // RGB Calculation
    const emptyField = totalRGBLoaded - sellQty;
    const ans = actualReturn + emptyField;
    const dayWiseShort = totalRGBLoaded - ans;
    
    // Get previous cumulative
    const previousCollections = await CashCollection.find({ 
      driverId,
      createdAt: { $lt: new Date() }
    }).sort({ createdAt: -1 }).limit(1);
    
    const previousCumulative = previousCollections[0]?.rgbCalculation?.cumulativeShort || 0;
    const cumulativeShort = previousCumulative + dayWiseShort;
    
    cashCollection.rgbCalculation = {
      totalRGBLoaded,
      sellQty,
      actualReturn,
      expectedReturn: sellQty,
      emptyField,
      shortMore: dayWiseShort,
      dayWiseShort,
      cumulativeShort
    };
    
    console.log('🍾 RGB Calculation:', {
      totalRGBLoaded,
      sellQty,
      actualReturn,
      emptyField,
      dayWiseShort: dayWiseShort >= 0 ? `+${dayWiseShort} SHORT` : `${Math.abs(dayWiseShort)} EXTRA`,
      cumulativeShort: cumulativeShort >= 0 ? `+${cumulativeShort} SHORT` : `${Math.abs(cumulativeShort)} EXTRA`
    });
  }
  
  // ========== NEW: ADD BACK BILL CANCEL ITEMS TO INVENTORY ==========
  if (billCancelItems && billCancelItems.length > 0) {
    const Product = (await import('../models/Product.js')).default;
    
    console.log(`📦 Adding back ${billCancelItems.length} canceled items to inventory...`);
    
    for (const item of billCancelItems) {
      if (item.productId && item.quantity > 0) {
        const product = await Product.findById(item.productId);
        if (product) {
          const previousQty = product.quantity;
          product.quantity += item.quantity;
          await product.save();
          
          console.log(`  ✅ ${item.productName}: Added ${item.quantity} back (${previousQty} → ${product.quantity})`);
        }
      }
    }
    
    console.log(`✅ Bill cancel items restored to inventory`);
  }

  console.log('💾 Saving cash collection with all calculations:', {
    billCancelItemsCount: billCancelItems?.length,
    totalBillCancelAmount,
    diffAmount,
    rgbShort: cashCollection.rgbCalculation?.dayWiseShort || 0
  });

  await cashCollection.save();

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
      // Filter: Must have both chequeAmount > 0 AND chequeNumber
      if (!allocation.chequeAmount || allocation.chequeAmount <= 0) {
        continue;
      }

      if (!allocation.chequeNumber || allocation.chequeNumber.trim() === '') {
        continue;
      }

      // Check for duplicates by cheque number
      const existingCheque = await ChequeManagement.findOne({
        chequeNumber: allocation.chequeNumber
      });

      if (existingCheque) {
        console.log(`⚠️ Cheque ${allocation.chequeNumber} already exists, skipping...`);
        continue;
      }

      // Prepare cheque data
      const chequeData = {
        chequeNumber: allocation.chequeNumber,
        amount: allocation.chequeAmount,
        depositDate: allocation.chequeDate || collection.collectionDate || new Date(),
        bankName: allocation.bankName || 'Unknown Bank',
        
        // References
        driverId: collection.driverId,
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
        
        // Status based on source
        status: source === 'Bounce Recovery' ? 'Bounced' : 'Pending',
        
        // Recovery tracking - Initialize properly
        totalRecovered: 0,
        outstandingAmount: allocation.chequeAmount,
        
        // Additional details
        remarks: allocation.remarks || `Auto-created from ${source}`,
        
        // Tracking
        createdAt: new Date(),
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
      // Handle duplicate key errors gracefully
      if (error.code === 11000) {
        const successCount = chequesToCreate.length - (error.writeErrors?.length || 0);
        console.log(`⚠️ Some cheques already existed. Created: ${successCount}`);
        return successCount;
      }
      console.error('❌ Error bulk creating cheques:', error.message);
      return 0;
    }
  }

  return 0;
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
    limit = 20
  } = filters;

  const query = {};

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
      query.collectionDate.$lte = new Date(endDate);
    }
  }

  const skip = (page - 1) * limit;

  const [collections, total] = await Promise.all([
    CashCollection.find(query)
      .populate('driverId', 'name phone')
      .populate('dispatchId')
      .populate('verifiedBy', 'name')
      .populate('billCancelItems.productId', 'name code')
      .sort({ collectionDate: -1 })
      .skip(skip)
      .limit(limit),
    CashCollection.countDocuments(query)
  ]);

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
      select: 'loadNumber scheduledDate pickListId pickListTotals manualProductsTotals counterSalesTotals grandTotals',
      populate: {
        path: 'pickListId',
        select: 'pickListNumber expectedCollection totalCollected totalItems totalSellQty'
      }
    });

  if (!collection) {
    throw new Error('Cash collection not found');
  }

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
  const collection = await CashCollection.findById(collectionId);

  if (!collection) {
    throw new Error('Cash collection not found');
  }

  if (collection.status !== 'Submitted') {
    throw new Error('Only submitted collections can be updated');
  }

  const { denominations, expectedCash, notes } = updateData;

  if (denominations) {
    collection.denominations = denominations;
  }

  if (expectedCash !== undefined) {
    collection.expectedCash = expectedCash;
  }

  if (notes) {
    collection.notes = notes;
  }

  await collection.save();

  return await CashCollection.findById(collectionId)
    .populate('driverId', 'name phone')
    .populate('dispatchId');
};

/**
 * Get driver's cash collection statistics
 */
export const getDriverCashStats = async (driverId, startDate, endDate) => {
  const query = { driverId };

  if (startDate || endDate) {
    query.collectionDate = {};
    if (startDate) {
      query.collectionDate.$gte = new Date(startDate);
    }
    if (endDate) {
      query.collectionDate.$lte = new Date(endDate);
    }
  }

  const collections = await CashCollection.find(query).sort({ collectionDate: -1, createdAt: -1 });

  console.log(`📊 Getting stats for driver ${driverId}, found ${collections.length} collections`);

  const stats = {
    totalCollections: collections.length,
    totalCashCollected: 0,
    totalExpectedCash: 0,
    totalVariance: 0,
    cumulativeVariance: 0,
    submitted: 0,
    verified: 0,
    reconciled: 0
  };

  // Get the latest cumulative variance (from most recent collection)
  if (collections.length > 0) {
    stats.cumulativeVariance = collections[0].cumulativeVariance || 0;
    console.log(`📊 Latest collection cumulative variance: ${stats.cumulativeVariance}`);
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
  const collection = await CashCollection.findById(collectionId);

  if (!collection) {
    throw new Error('Cash collection not found');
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

  // ✅ BIFURCATION/ALLOCATION ARRAYS
  if (details.cashAllocations !== undefined) {
    updateData.cashAllocations = details.cashAllocations;
    console.log(`💵 Saving ${details.cashAllocations.length} cash allocations`);
  }

  if (details.chequeAllocations !== undefined) {
    updateData.chequeAllocations = details.chequeAllocations;
    console.log(`💳 Saving ${details.chequeAllocations.length} cheque allocations`);
  }

  if (details.creditAllocations !== undefined) {
    updateData.creditAllocations = details.creditAllocations;
    console.log(`📝 Saving ${details.creditAllocations.length} credit allocations`);
  }

  if (details.previousCredits !== undefined) {
    updateData.previousCredits = details.previousCredits;
    console.log(`📋 Saving ${details.previousCredits.length} previous credits`);
  }

  if (details.creditReceivedAllocations !== undefined) {
    updateData.creditReceivedAllocations = details.creditReceivedAllocations;
    console.log(`✅ Saving ${details.creditReceivedAllocations.length} credit received allocations`);
  }

  if (details.bounceReceivedAllocations !== undefined) {
    updateData.bounceReceivedAllocations = details.bounceReceivedAllocations;
    console.log(`⚠️ Saving ${details.bounceReceivedAllocations.length} bounce received allocations`);
  }

  // ✅ SEGREGATION STATUS - Auto-calculate based on bifurcation
  const cashTotal = collection.totalCashCollected || 0;
  const chequeTotal = collection.totalChequeReceived || 0;
  const creditTotal = collection.totalCreditGiven || 0;
  const creditReceivedTotal = (collection.creditReceivedCash || 0) + (collection.creditReceivedCheque || 0);
  const bounceReceivedTotal = (collection.bounceReceivedCash || 0) + (collection.bounceReceivedCheque || 0);

  if (details.cashAllocations || details.chequeAllocations || details.creditAllocations || 
      details.creditReceivedAllocations || details.bounceReceivedAllocations) {
    
    const cashAllocated = (details.cashAllocations || []).reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
    const chequeAllocated = (details.chequeAllocations || []).reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
    const creditAllocated = (details.creditAllocations || []).reduce((sum, item) => sum + (parseFloat(item.creditAmount) || 0), 0);
    const creditReceivedAllocated = (details.creditReceivedAllocations || []).reduce((sum, item) => 
      sum + (parseFloat(item.cashAmount) || 0) + (parseFloat(item.chequeAmount) || 0), 0);
    const bounceReceivedAllocated = (details.bounceReceivedAllocations || []).reduce((sum, item) => 
      sum + (parseFloat(item.cashAmount) || 0) + (parseFloat(item.chequeAmount) || 0), 0);

    const isCashFullySegregated = cashTotal === 0 || Math.abs(cashTotal - cashAllocated) < 0.01;
    const isChequeFullySegregated = chequeTotal === 0 || Math.abs(chequeTotal - chequeAllocated) < 0.01;
    const isCreditFullySegregated = creditTotal === 0 || Math.abs(creditTotal - creditAllocated) < 0.01;
    const isCreditReceivedFullySegregated = creditReceivedTotal === 0 || Math.abs(creditReceivedTotal - creditReceivedAllocated) < 0.01;
    const isBounceReceivedFullySegregated = bounceReceivedTotal === 0 || Math.abs(bounceReceivedTotal - bounceReceivedAllocated) < 0.01;

    if (isCashFullySegregated && isChequeFullySegregated && isCreditFullySegregated && 
        isCreditReceivedFullySegregated && isBounceReceivedFullySegregated) {
      updateData.segregationStatus = 'Fully Segregated';
      updateData.segregatedBy = updatedBy;
      updateData.segregatedAt = new Date();
    } else if (cashAllocated > 0 || chequeAllocated > 0 || creditAllocated > 0 || 
               creditReceivedAllocated > 0 || bounceReceivedAllocated > 0) {
      updateData.segregationStatus = 'Partially Segregated';
    } else {
      updateData.segregationStatus = 'Pending';
    }
  }

  // Capture transaction history for bifurcation
  const userDetails = await Driver.findById(updatedBy).select('name role');
  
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
      bounceReceivedAllocations: details.bounceReceivedAllocations ? details.bounceReceivedAllocations.length : 0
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

  // ✅ AUTO-CREATE CHEQUES FROM ALL SOURCES
  let totalChequesCreated = 0;
  
  try {
    // Source 1: Cheque Allocations (bifurcated tab)
    if (details.chequeAllocations && details.chequeAllocations.length > 0) {
      const created = await autoCreateChequesFromAllocations(
        updatedCollection,
        details.chequeAllocations,
        'Direct Collection'
      );
      totalChequesCreated += created;
    }

    // Source 2: Credit Received Allocations (with cheques)
    if (details.creditReceivedAllocations && details.creditReceivedAllocations.length > 0) {
      const created = await autoCreateChequesFromAllocations(
        updatedCollection,
        details.creditReceivedAllocations,
        'Credit Recovery'
      );
      totalChequesCreated += created;
    }

    // Source 3: Bounce Received Allocations (with cheques)
    if (details.bounceReceivedAllocations && details.bounceReceivedAllocations.length > 0) {
      const created = await autoCreateChequesFromAllocations(
        updatedCollection,
        details.bounceReceivedAllocations,
        'Bounce Recovery'
      );
      totalChequesCreated += created;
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
    // Don't fail the entire update if cheque creation fails
  }

  // Log final segregation status
  console.log(`📊 Collection updated successfully`);
  console.log(`   - Segregation Status: ${updatedCollection.segregationStatus}`);
  console.log(`   - Cash Allocations: ${updatedCollection.cashAllocations?.length || 0}`);
  console.log(`   - Cheque Allocations: ${updatedCollection.chequeAllocations?.length || 0}`);
  console.log(`   - Credit Allocations: ${updatedCollection.creditAllocations?.length || 0}`);
  console.log(`   - Credit Received: ${updatedCollection.creditReceivedAllocations?.length || 0}`);
  console.log(`   - Bounce Received: ${updatedCollection.bounceReceivedAllocations?.length || 0}`);

  // ============================
  // AUTO-CREATE CASH MANAGEMENT ENTRIES
  // ============================
  try {
    let totalCashEntriesCreated = 0;
    
    if (details.cashAllocations && details.cashAllocations.length > 0) {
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
          createdBy: updatedBy
        });
        totalCashEntriesCreated++;
      }
      console.log(`✅ Created ${totalCashEntriesCreated} cash management entries`);
    }
  } catch (error) {
    console.error('❌ Error auto-creating cash entries:', error.message);
  }

  // ============================
  // AUTO-CREATE CREDIT MANAGEMENT TRANSACTIONS
  // ============================
  try {
    let totalCreditTransactionsCreated = 0;
    
    // Credit given
    if (details.creditAllocations && details.creditAllocations.length > 0) {
      console.log(`💳 Processing ${details.creditAllocations.length} credit allocations...`);
      for (const allocation of details.creditAllocations) {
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
          // Use invoiceNumber if provided, or generate from billReference
          const invoiceNum = allocation.invoiceNumber || 
            allocation.billReference?.billNumber || 
            `CR-${updatedCollection._id.toString().slice(-8)}-${Date.now().toString().slice(-6)}`;
          
          await createLedgerEntry({
            customerId: allocation.shopId,
            customerName: allocation.shopName,
            customerType: allocation.shopType || 'Retailer',
            transactionType: 'CREDIT_GIVEN',
            amount: parseFloat(allocation.creditAmount),
            invoiceNumber: invoiceNum,
            invoiceDate: updatedCollection.collectionDate,
            source: 'COLLECTION_BIFURCATION',
            collectionId: updatedCollection._id,
            driverId: updatedCollection.driverId,
            description: `Credit given - ${allocation.remarks || 'Collection bifurcation'}`,
            createdBy: updatedBy
          });
          console.log(`✅ Created ledger entry for credit given: ${allocation.shopName} - ₹${allocation.creditAmount} (Invoice: ${invoiceNum})`);
        } catch (ledgerError) {
          console.error(`❌ Failed to create ledger entry for ${allocation.shopName}:`, ledgerError.message);
        }
        
        totalCreditTransactionsCreated++;
      }
    }
    
    // Credit received (payments)
    if (details.creditReceivedAllocations && details.creditReceivedAllocations.length > 0) {
      console.log(`💵 Processing ${details.creditReceivedAllocations.length} credit received allocations...`);
      for (const allocation of details.creditReceivedAllocations) {
        const totalPayment = (allocation.cashAmount || 0) + (allocation.chequeAmount || 0);
        if (totalPayment > 0) {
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
            // Use invoiceNumber if provided, or get from billReference
            const invoiceNum = allocation.invoiceNumber || allocation.billReference?.billNumber;
            
            await createLedgerEntry({
              customerId: allocation.shopId,
              customerName: allocation.shopName,
              customerType: allocation.shopType || 'Retailer',
              transactionType: 'CREDIT_RECEIVED',
              amount: -parseFloat(totalPayment), // Negative = payment received
              invoiceNumber: invoiceNum,
              paymentMode: allocation.chequeAmount > 0 ? 'CHEQUE' : 'CASH',
              chequeNumber: allocation.chequeNumber,
              chequeDate: allocation.chequeDate,
              bankName: allocation.bankName,
              source: 'COLLECTION_BIFURCATION',
              collectionId: updatedCollection._id,
              driverId: updatedCollection.driverId,
              description: `Credit recovered: Cash ₹${allocation.cashAmount || 0}, Cheque ₹${allocation.chequeAmount || 0}`,
              createdBy: updatedBy
            });
            console.log(`✅ Created ledger entry for credit received: ${allocation.shopName} - ₹${totalPayment}${invoiceNum ? ' (Invoice: ' + invoiceNum + ')' : ''}`);
          } catch (ledgerError) {
            console.error(`❌ Failed to create ledger entry for ${allocation.shopName}:`, ledgerError.message);
          }
          
          totalCreditTransactionsCreated++;
        }
      }
    }
    
    // Bounce received (payments from bounced cheques)
    if (details.bounceReceivedAllocations && details.bounceReceivedAllocations.length > 0) {
      console.log(`🔄 Processing ${details.bounceReceivedAllocations.length} bounce received allocations...`);
      for (const allocation of details.bounceReceivedAllocations) {
        const totalPayment = (allocation.cashAmount || 0) + (allocation.chequeAmount || 0);
        if (totalPayment > 0) {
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
              remarks: `Bounce recovery: Cash ₹${allocation.cashAmount || 0}, Cheque ₹${allocation.chequeAmount || 0}${allocation.remarks ? ' - ' + allocation.remarks : ''}`
            },
            updatedBy
          );
          
          // Create CreditLedger entry
          try {
            // Use invoiceNumber if provided, or get from billReference
            const invoiceNum = allocation.invoiceNumber || allocation.billReference?.billNumber;
            
            await createLedgerEntry({
              customerId: allocation.shopId,
              customerName: allocation.shopName,
              customerType: allocation.shopType || 'Retailer',
              transactionType: 'CREDIT_RECEIVED',
              amount: -parseFloat(totalPayment), // Negative = payment received
              invoiceNumber: invoiceNum,
              paymentMode: allocation.chequeAmount > 0 ? 'CHEQUE' : 'CASH',
              chequeNumber: allocation.chequeNumber,
              chequeDate: allocation.chequeDate,
              bankName: allocation.bankName,
              source: 'COLLECTION_BIFURCATION',
              collectionId: updatedCollection._id,
              driverId: updatedCollection.driverId,
              description: `Bounce recovery: Cash ₹${allocation.cashAmount || 0}, Cheque ₹${allocation.chequeAmount || 0}`,
              createdBy: updatedBy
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
  }

  // ============================
  // AUTO-CREATE DAILY EXPENSE RECORD
  // ============================
  try {
    const dailyExpenseAmount = updatedCollection.commonCollection?.dailyExpenseAmount || 0;
    
    if (dailyExpenseAmount > 0) {
      console.log(`💵 Creating daily expense record: ₹${dailyExpenseAmount}`);
      
      await Expense.create({
        category: 'Petty Cash',
        description: `Daily expense from driver collection - ${updatedCollection.driverId?.name || 'Unknown Driver'}`,
        amount: parseFloat(dailyExpenseAmount),
        date: updatedCollection.collectionDate || new Date(),
        paymentMode: 'Cash',
        paidTo: updatedCollection.driverId?.name || 'Driver',
        status: 'Pending',
        remarks: `Auto-created from cash collection bifurcation. Collection ID: ${updatedCollection._id}`,
        createdBy: updatedBy
      });
      
      console.log(`✅ Daily expense record created successfully`);
    }
  } catch (error) {
    console.error('❌ Error auto-creating daily expense:', error.message);
  }

  return updatedCollection;
};

/**
 * Delete cash collection (only if not verified)
 */
export const deleteCashCollection = async (collectionId) => {
  const collection = await CashCollection.findById(collectionId);

  if (!collection) {
    throw new Error('Cash collection not found');
  }

  if (collection.status !== 'Submitted') {
    throw new Error('Only submitted collections can be deleted');
  }

  await CashCollection.findByIdAndDelete(collectionId);

  return { message: 'Cash collection deleted successfully' };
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
      query.cancelledAt.$gte = new Date(startDate);
    }
    if (endDate) {
      query.cancelledAt.$lte = new Date(endDate);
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
      .limit(limit),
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
    dateQuery.$gte = new Date(startDate);
  }
  if (endDate) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    dateQuery.$lte = end;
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
    .sort({ collectionDate: -1 });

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
    dateQuery.$gte = new Date(startDate);
  }
  if (endDate) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    dateQuery.$lte = end;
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
    .sort({ collectionDate: -1 });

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
  const { driverId, startDate, endDate } = filters;
  
  const query = {};
  
  if (driverId) {
    query.driverId = driverId;
  }
  
  if (startDate || endDate) {
    query.collectionDate = {};
    if (startDate) {
      query.collectionDate.$gte = new Date(startDate);
    }
    if (endDate) {
      // End date should include the entire day
      const endDateObj = new Date(endDate);
      endDateObj.setHours(23, 59, 59, 999);
      query.collectionDate.$lte = endDateObj;
    }
  }
  
  const collections = await CashCollection.find(query)
    .populate('driverId', 'name')
    .sort({ collectionDate: -1 });
  
  const allCashItems = [];
  let totalCashAllocated = 0;
  let segregatedCount = 0;
  let pendingBifurcationCount = 0;
  
  for (const collection of collections) {
    const isSegregated = collection.isSegregated || false;
    
    // 1. Process cash allocations (from bifurcated collections)
    if (collection.cashAllocations && collection.cashAllocations.length > 0) {
      for (const cashAlloc of collection.cashAllocations) {
        let customerName = 'Unknown Customer';
        let customerPhone = '';
        let customerType = '';
        
        // Try to get customer details
        if (cashAlloc.shopId) {
          if (cashAlloc.shopType === 'Retailer') {
            const retailer = await Retailer.findById(cashAlloc.shopId);
            if (retailer) {
              customerName = retailer.shopName;
              customerPhone = retailer.contactNumber;
              customerType = 'Retailer';
            }
          } else if (cashAlloc.shopType === 'Wholesaler') {
            const wholesaler = await Wholesaler.findById(cashAlloc.shopId);
            if (wholesaler) {
              customerName = wholesaler.shopName;
              customerPhone = wholesaler.contactNumber;
              customerType = 'Wholesaler';
            }
          }
        }
        
        allCashItems.push({
          id: cashAlloc._id?.toString(),
          collectionId: collection._id?.toString(),
          driverId: collection.driverId?._id?.toString(),
          driverName: collection.driverId?.name || 'Unknown Driver',
          
          date: collection.collectionDate,
          collectionDate: collection.collectionDate,
          
          customerName,
          customerPhone,
          customerType,
          shopId: cashAlloc.shopId?.toString(),
          shopType: cashAlloc.shopType,
          
          amount: cashAlloc.cashAmount || 0,
          denominations: cashAlloc.denominations || [],
          coins: cashAlloc.coins || 0,
          
          billNumber: cashAlloc.billNumber || 'N/A',
          pickListNumber: collection.picklistCollection?.pickListNumber || 'N/A',
          loadNumber: collection.driverLoadId?.loadNumber || collection.dispatchId?.dispatchNumber || 'N/A',
          billReference: cashAlloc.billReference || null,
          
          remarks: cashAlloc.remarks || '',
          
          isSegregated: true,
          status: 'Allocated'
        });
        
        totalCashAllocated += cashAlloc.cashAmount || 0;
        segregatedCount++;
      }
    }
    
    // 2. Process collections pending bifurcation
    // If collection has cash but no allocations yet, show as pending
    const totalCashInCollection = collection.grandTotals?.cash || 
                                   collection.totalCashCollected || 
                                   0;
    
    if (totalCashInCollection > 0 && (!collection.cashAllocations || collection.cashAllocations.length === 0)) {
      // This collection has cash but hasn't been bifurcated yet
      allCashItems.push({
        id: `pending-${collection._id}`,
        collectionId: collection._id?.toString(),
        driverId: collection.driverId?._id?.toString(),
        driverName: collection.driverId?.name || 'Unknown Driver',
        
        date: collection.collectionDate,
        collectionDate: collection.collectionDate,
        
        customerName: 'Pending Bifurcation',
        customerPhone: '',
        customerType: '',
        
        amount: totalCashInCollection,
        denominations: collection.denominations || [],
        coins: 0,
        
        billNumber: 'N/A',
        pickListNumber: collection.picklistCollection?.pickListNumber || 'N/A',
        loadNumber: collection.driverLoadId?.loadNumber || collection.dispatchId?.dispatchNumber || 'N/A',
        billReference: null,
        
        remarks: 'This cash needs to be bifurcated by admin to specific customers',
        
        isSegregated: false,
        status: 'Pending - Admin Bifurcation Required'
      });
      
      totalCashAllocated += totalCashInCollection;
      pendingBifurcationCount++;
    }
  }
  
  const summary = {
    totalCashAllocated,
    segregatedCount,
    pendingBifurcationCount,
    totalItems: allCashItems.length
  };
  
  return {
    summary,
    items: allCashItems
  };
};
