import * as cashCollectionService from '../services/cashCollectionService.js';
import ManualCashEntry from '../models/ManualCashEntry.js';
import { searchSettlementShops } from '../services/settlementShopSearch.js';

export const getSettlementShops = async (req, res, next) => {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const shops = await searchSettlementShops(query);
    res.json({ success: true, data: shops });
  } catch (error) {
    next(error);
  }
};

/**
 * Submit a new cash collection
 */
export const submitCashCollection = async (req, res, next) => {
  try {
    // DEBUG: Log what controller receives from driver app
    const collectionData = {
      ...req.body,
      driverId: req.user.role === 'Driver' ? req.user._id : req.body.driverId
    };

    const collection = await cashCollectionService.submitCashCollection(collectionData);

    res.status(201).json({
      success: true,
      message: 'Cash collection submitted successfully',
      data: collection
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get all cash collections
 */
export const getAllCashCollections = async (req, res, next) => {
  try {
    const filters = {
      driverId: req.query.driverId,
      status: req.query.status,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      page: parseInt(req.query.page) || 1,
      limit: parseInt(req.query.limit) || 20,
      includeSalesQty: req.query.includeSalesQty === 'true'
    };

    // If driver, only show their own collections
    if (req.user.role === 'Driver') {
      filters.driverId = req.user._id;
    }

    const result = await cashCollectionService.getAllCashCollections(filters);

    res.status(200).json({
      success: true,
      data: result.collections,
      pagination: result.pagination
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get cash collection by ID
 */
export const getCashCollectionById = async (req, res, next) => {
  try {
    const collection = await cashCollectionService.getCashCollectionById(req.params.id);

    // If driver, ensure they can only see their own collection
    if (req.user.role === 'Driver' && collection.driverId._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // Force no-cache to prevent stale data display
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');

    res.status(200).json({
      success: true,
      data: collection
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Verify a cash collection
 */
export const verifyCashCollection = async (req, res, next) => {
  try {
    const { notes } = req.body;
    const collection = await cashCollectionService.verifyCashCollection(
      req.params.id,
      req.user._id,
      notes
    );

    res.status(200).json({
      success: true,
      message: 'Cash collection verified successfully',
      data: collection
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Reconcile a cash collection
 */
export const reconcileCashCollection = async (req, res, next) => {
  try {
    const { notes } = req.body;
    const collection = await cashCollectionService.reconcileCashCollection(
      req.params.id,
      req.user._id,
      notes
    );

    res.status(200).json({
      success: true,
      message: 'Cash collection reconciled successfully',
      data: collection
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update cash collection
 */
export const updateCashCollection = async (req, res, next) => {
  try {
    const collection = await cashCollectionService.updateCashCollection(
      req.params.id,
      req.body
    );

    res.status(200).json({
      success: true,
      message: 'Cash collection updated successfully',
      data: collection
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get driver cash statistics
 */
export const getDriverCashStats = async (req, res, next) => {
  try {
    const driverId = req.user.role === 'Driver' ? req.user._id : req.params.driverId;
    const { startDate, endDate } = req.query;

    const stats = await cashCollectionService.getDriverCashStats(driverId, startDate, endDate);

    res.status(200).json({
      success: true,
      data: stats
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update collection details (cheque, credit, bounce)
 */
export const updateCollectionDetails = async (req, res, next) => {
  try {
    const collection = await cashCollectionService.updateCollectionDetails(
      req.params.id,
      req.body,
      req.user._id
    );

    // Extract warnings if any (set by service layer for non-fatal issues)
    const warnings = collection._warnings || [];
    const responseData = { ...collection };
    delete responseData._warnings;

    res.status(200).json({
      success: true,
      message: warnings.length > 0
        ? `Collection saved with ${warnings.length} warning(s)`
        : 'Collection details updated successfully',
      warnings: warnings.length > 0 ? warnings : undefined,
      data: responseData
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Unlock a fully-segregated collection so it can be edited (Admin only)
 */
export const unlockCollection = async (req, res, next) => {
  try {
    const collection = await cashCollectionService.unlockCollection(
      req.params.id,
      req.user._id
    );
    res.status(200).json({
      success: true,
      message: 'Collection unlocked for editing',
      data: { segregationStatus: collection.segregationStatus }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Surgically update a single allocation entry and propagate changes downstream
 * Body: { tab, allocationId, newData }
 */
export const surgicalUpdateAllocation = async (req, res, next) => {
  try {
    const { tab, allocationId, newData } = req.body;
    if (!tab || !allocationId || !newData) {
      return res.status(400).json({ success: false, message: 'tab, allocationId, and newData are required' });
    }
    const results = await cashCollectionService.surgicalUpdateAllocation(
      req.params.id,
      tab,
      allocationId,
      newData,
      req.user._id
    );
    res.status(200).json({
      success: true,
      message: 'Allocation updated successfully',
      data: results
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Delete cash collection
 */
export const deleteCashCollection = async (req, res, next) => {
  try {
    const result = await cashCollectionService.deleteCashCollection(req.params.id);

    res.status(200).json({
      success: true,
      message: result.message
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Cancel a bill/collection
 */
export const cancelBill = async (req, res, next) => {
  try {
    const { cancellationReason } = req.body;
    
    if (!cancellationReason || cancellationReason.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Cancellation reason is required'
      });
    }

    const collection = await cashCollectionService.cancelBill(
      req.params.id,
      req.user._id,
      cancellationReason
    );

    res.status(200).json({
      success: true,
      message: 'Bill cancelled successfully. Stock will be returned to inventory.',
      data: collection
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get cancelled bills
 */
export const getCancelledBills = async (req, res, next) => {
  try {
    const filters = {
      driverId: req.query.driverId,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      page: parseInt(req.query.page) || 1,
      limit: parseInt(req.query.limit) || 20
    };

    // If driver, only show their own cancelled bills
    if (req.user.role === 'Driver') {
      filters.driverId = req.user._id;
    }

    const result = await cashCollectionService.getCancelledBills(filters);

    res.status(200).json({
      success: true,
      data: result.bills,
      pagination: result.pagination
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get driver credit report
 * Shows all credits (variance) the driver is responsible to collect
 */
export const getDriverCreditReport = async (req, res, next) => {
  try {
    // Get driver ID - either from params or from logged-in user
    const driverId = req.user.role === 'Driver' 
      ? req.user._id 
      : req.params.driverId || req.query.driverId;

    if (!driverId) {
      return res.status(400).json({
        success: false,
        message: 'Driver ID is required'
      });
    }

    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      viewType: req.query.viewType || 'all'
    };

    const report = await cashCollectionService.getDriverCreditReport(driverId, filters);

    res.status(200).json({
      success: true,
      data: report
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get all credit collections for admin dashboard
 */
export const getCreditCollections = async (req, res, next) => {
  try {
    const filters = {
      driverId: req.query.driverId,
      startDate: req.query.startDate,
      endDate: req.query.endDate
    };

    const data = await cashCollectionService.getCreditCollections(filters);

    res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get all cash allocations from daily cash collections
 * For Cash Collections dashboard
 */
export const getCashAllocations = async (req, res, next) => {
  try {
    const filters = {
      driverId: req.query.driverId,
      startDate: req.query.startDate,
      endDate: req.query.endDate
    };

    const data = await cashCollectionService.getCashAllocations(filters);

    res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Create a manual cash entry (admin-added counter cash)
 */
export const createManualCashEntry = async (req, res, next) => {
  try {
    const {
      customerName,
      customerType,
      driverId,
      driverName,
      date,
      billNumber,
      loadNumber,
      amount,
      denominations,
      coins,
      remarks
    } = req.body;

    if (!customerName || !date || amount === undefined || amount === null) {
      return res.status(400).json({ success: false, message: 'customerName, date, and amount are required' });
    }

    const normalizedCoins = Number(coins);
    const normalizedDenominations = (denominations || []).map(d => ({
      noteValue: Number(d.noteValue),
      noteCount: Number(d.noteCount),
      totalAmount: Number(d.noteValue) * Number(d.noteCount)
    })).filter(d => d.noteValue > 0 && d.noteCount !== 0);

    const manualEntryPayload = {
      customerName,
      customerType: customerType || 'Retailer',
      driverId: driverId || null,
      driverName: driverName || '',
      date: new Date(date),
      billNumber: billNumber || '',
      loadNumber: loadNumber || '',
      amount: Number(amount),
      denominations: normalizedDenominations,
      coins: Number.isFinite(normalizedCoins) ? normalizedCoins : 0,
      remarks: remarks || '',
      createdBy: req.user?.name || 'Admin'
    };

    let entry;
    try {
      entry = await ManualCashEntry.create(manualEntryPayload);
    } catch (createErr) {
      const coinsValidationError = createErr?.name === 'ValidationError' && createErr?.errors?.coins;
      if (!coinsValidationError || (manualEntryPayload.coins >= 0)) {
        throw createErr;
      }

      const now = new Date();
      const insertResult = await ManualCashEntry.collection.insertOne({
        ...manualEntryPayload,
        createdAt: now,
        updatedAt: now
      });
      entry = await ManualCashEntry.findById(insertResult.insertedId);
    }

    res.status(201).json({ success: true, data: entry, message: 'Manual cash entry created' });
  } catch (error) {
    next(error);
  }
};

/**
 * Update a manual cash entry (admin-added counter cash)
 */
export const updateManualCashEntry = async (req, res, next) => {
  try {
    const entry = await cashCollectionService.updateManualCashEntry(req.params.id, req.body);
    res.status(200).json({
      success: true,
      message: 'Manual cash entry updated successfully',
      data: entry
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Delete a manual cash entry (admin-added counter cash)
 */
export const deleteManualCashEntry = async (req, res, next) => {
  try {
    const result = await cashCollectionService.deleteManualCashEntry(req.params.id);
    res.status(200).json({
      success: true,
      message: result.message
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update a credit payment cash entry (from invoice report payment)
 */
export const updateCreditPaymentEntry = async (req, res, next) => {
  try {
    const { collectionId, paymentId } = req.params;
    const result = await cashCollectionService.updateCreditPaymentEntry(collectionId, paymentId, req.body);
    res.status(200).json({
      success: true,
      message: 'Credit payment cash entry updated successfully',
      data: result
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Delete a credit payment cash entry (from invoice report payment)
 */
export const deleteCreditPaymentEntry = async (req, res, next) => {
  try {
    const { collectionId, paymentId } = req.params;
    const result = await cashCollectionService.deleteCreditPaymentEntry(collectionId, paymentId);
    res.status(200).json({
      success: true,
      message: result.message,
      data: result.data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get driver-wise RGB statistics
 * For admin dashboard RGB tab
 */
export const getDriverWiseRGBStats = async (req, res, next) => {
  try {
    const { startDate, endDate, driverId } = req.query;
    const data = await cashCollectionService.getDriverWiseRGBStats(startDate, endDate, driverId);

    res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get driver monthly stats (per-day RGB + Cash short/more for all drivers)
 */
export const getDriverMonthlyStats = async (req, res, next) => {
  try {
    const year = parseInt(req.query.year) || new Date().getFullYear();
    const month = parseInt(req.query.month) || (new Date().getMonth() + 1);
    if (month < 1 || month > 12) {
      return res.status(400).json({ success: false, message: 'Month must be 1-12' });
    }
    const data = await cashCollectionService.getDriverMonthlyStats(year, month);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

/**
 * Get Invoice-wise Credit Report for Driver
 * Shows all invoices with credit for this driver with payment ledger
 */
export const getDriverInvoiceCreditReport = async (req, res, next) => {
  try {
    const driverId = req.params.driverId || req.user._id;
    const { startDate, endDate, outletName } = req.query;
    
    const data = await cashCollectionService.getDriverInvoiceCreditReport(driverId, {
      startDate,
      endDate,
      outletName
    });

    res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Allocate Bill Cancellation for Counter Sales
 * Partial cancellation - only cancels the entered amount, not the full bill
 * POST /api/cash-collections/:id/allocate-bill-cancellation
 */
export const allocateBillCancellation = async (req, res, next) => {
  try {
    const { collectionId } = req.params;
    const { allocations } = req.body;

    if (!allocations || !Array.isArray(allocations) || allocations.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Bill cancellation allocations are required'
      });
    }

    const result = await cashCollectionService.allocateBillCancellation(
      collectionId,
      allocations,
      req.user._id
    );

    res.status(200).json({
      success: true,
      message: 'Bill cancellations allocated successfully',
      data: result
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Save denomination adjustment (swap notes, keep same total)
 */
/**
 * Get denomination adjustment history
 */
export const getDenominationAdjustments = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    const adjustments = await cashCollectionService.getDenominationAdjustments({ startDate, endDate });
    res.status(200).json({ success: true, data: adjustments });
  } catch (error) {
    next(error);
  }
};

/**
 * Save denomination adjustment (swap notes, keep same total)
 */
export const saveDenominationAdjustment = async (req, res, next) => {
  try {
    const { adjustedByName, before, after, remarks, adjustmentDate } = req.body;

    if (!adjustedByName || !adjustedByName.trim()) {
      return res.status(400).json({ success: false, message: 'Adjusted by name is required' });
    }
    if (!before || !after) {
      return res.status(400).json({ success: false, message: 'Before and after denomination data required' });
    }

    const adjustment = await cashCollectionService.saveDenominationAdjustment({
      adjustedByName: adjustedByName.trim(),
      adjustedByUserId: req.user._id,
      before,
      after,
      remarks,
      adjustmentDate
    });

    res.status(200).json({
      success: true,
      message: 'Denomination adjustment saved successfully',
      data: adjustment
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get driver's available credit (for non-premium store allocations)
 */
export const getDriverAvailableCredit = async (req, res, next) => {
  try {
    const driverId = req.params.driverId || req.user._id;
    const result = await cashCollectionService.getDriverAvailableCredit(driverId);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};
