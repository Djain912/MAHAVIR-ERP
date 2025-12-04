import CashCollection from '../models/CashCollection.js';
import DriverDispatch from '../models/DriverDispatch.js';
import DriverLoad from '../models/DriverLoad.js';
import Driver from '../models/Driver.js';
import ChequeManagement from '../models/ChequeManagement.js';
import Retailer from '../models/Retailer.js';
import Wholesaler from '../models/Wholesaler.js';
import * as cashManagementService from './cashManagementService.js';
import * as creditManagementService from './creditManagementService.js';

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
    hasGrandTotals: !!grandTotals
  });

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
    creditReceivedCash: creditReceivedCash || 0,
    creditReceivedCheque: creditReceivedCheque || 0,
    bounceReceivedCash: bounceReceivedCash || 0,
    bounceReceivedCheque: bounceReceivedCheque || 0,
    emptyBottlesReceived: emptyBottlesReceived || 0,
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
    grandTotals: grandTotals || undefined
  });

  console.log('💾 Saving cash collection with bill cancel items:', {
    billCancelItemsCount: billCancelItems?.length,
    billCancelItems: JSON.stringify(billCancelItems),
    totalBillCancelAmount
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

  // Update the collection
  const updatedCollection = await CashCollection.findByIdAndUpdate(
    collectionId,
    { ...updateData, updatedBy, updatedAt: new Date() },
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
        totalCreditTransactionsCreated++;
      }
    }
    
    // Credit received (payments)
    if (details.creditReceivedAllocations && details.creditReceivedAllocations.length > 0) {
      console.log(`💵 Processing ${details.creditReceivedAllocations.length} credit received allocations...`);
      for (const allocation of details.creditReceivedAllocations) {
        const totalPayment = (allocation.cashAmount || 0) + (allocation.chequeAmount || 0);
        if (totalPayment > 0) {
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
