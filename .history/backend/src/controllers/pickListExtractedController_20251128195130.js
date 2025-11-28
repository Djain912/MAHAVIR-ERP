/**
 * PickList Extracted Controller v2.0
 * Handles HTTP requests for extracted pick list operations
 * Updated: Added approval workflow before stock deduction
 */

import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import PickListExtracted from '../models/PickListExtracted.js';
import PickList from '../models/PickList.js';
import Product from '../models/Product.js';
import { successResponse, errorResponse } from '../utils/response.js';
import { reduceStockForPickList, reverseStockReduction, reduceStockBySellQty } from '../services/stockService.js';
import { processRGBReturns, getRGBTrackingRecords, getRGBTrackingById, verifyRGBReturns, settleRGBReturns, getRGBStatistics } from '../services/rgbTrackingService.js';
import { reconcilePickList, getReconciliationReports, getReconciliationStatistics, getVarianceBreakdown } from '../services/reconciliationService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Extract and save pick list from PDF (v2.0)
 * POST /api/picklists-extracted/upload
 * CHANGE: No longer auto-reduces stock - requires admin approval
 */
export const extractAndSavePickList = async (req, res, next) => {
  try {
    if (!req.file) {
      return errorResponse(res, 400, 'No PDF file uploaded');
    }

    const pdfPath = req.file.path;
    // Use v2 extraction script
    const pythonScript = path.join(__dirname, '../../extract_picklist_v2.py');

    console.log('📄 Extracting PDF (v2):', pdfPath);

    // Execute Python extraction script
    const python = spawn('python', [pythonScript, pdfPath]);
    
    let dataString = '';
    let errorString = '';

    python.stdout.on('data', (data) => {
      dataString += data.toString();
    });

    python.stderr.on('data', (data) => {
      errorString += data.toString();
    });

    python.on('close', async (code) => {
      if (code !== 0) {
        console.error('❌ Python extraction failed:', errorString);
        return errorResponse(res, 500, 'PDF extraction failed', { error: errorString });
      }

      try {
        const extractedData = JSON.parse(dataString);
        console.log('✅ Extracted data:', extractedData.pickListNumber);

        // Enrich items with isRgb flag based on product category
        if (extractedData.items && extractedData.items.length > 0) {
          const enrichedItems = await enrichItemsWithRGBStatus(extractedData.items);
          extractedData.items = enrichedItems;
          
          // Calculate RGB summary
          const rgbItems = enrichedItems.filter(item => item.isRgb);
          extractedData.totalRgbItems = rgbItems.length;
          extractedData.totalNonRgbItems = enrichedItems.length - rgbItems.length;
        }

        // Check if pick list already exists
        const existing = await PickListExtracted.findOne({ 
          pickListNumber: extractedData.pickListNumber 
        });

        if (existing) {
          // Update existing picklist instead of throwing error
          console.log('⚠️ Pick list already exists, updating:', extractedData.pickListNumber);
          
          // Reset approval status if re-uploading
          extractedData.approvalStatus = 'pending';
          extractedData.approvedAt = null;
          extractedData.approvedBy = null;
          extractedData.stockReduced = false;
          extractedData.stockReducedAt = null;
          
          Object.assign(existing, extractedData);
          await existing.save();
          
          return successResponse(res, 200, 'Pick list updated successfully (pending approval)', existing);
        }

        // Save to database with pending approval status
        const pickList = new PickListExtracted({
          ...extractedData,
          approvalStatus: 'pending'
        });
        await pickList.save();

        // NOTE: Stock is NOT reduced here anymore
        // Admin must approve first via /approve endpoint
        console.log('📋 Pick list saved with PENDING approval status');
        
        return successResponse(res, 201, 'Pick list extracted successfully. Awaiting admin approval before stock deduction.', {
          pickList,
          note: 'Stock will be deducted only after admin approval'
        });
      } catch (error) {
        console.error('❌ Error saving pick list:', error);
        return errorResponse(res, 500, 'Failed to save extracted data', { error: error.message });
      }
    });

  } catch (error) {
    next(error);
  }
};

/**
 * Approve pick list and reduce stock
 * POST /api/picklists-extracted/:id/approve
 */
export const approvePickList = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { notes } = req.body;
    const userId = req.user?._id || req.body.approvedBy;

    const pickList = await PickListExtracted.findById(id);
    
    if (!pickList) {
      return errorResponse(res, 404, 'Pick list not found');
    }

    if (pickList.approvalStatus === 'approved') {
      return errorResponse(res, 400, 'Pick list is already approved');
    }

    // Update approval status
    pickList.approvalStatus = 'approved';
    pickList.approvedAt = new Date();
    pickList.approvedBy = userId;
    pickList.approvalNotes = notes || '';

    // Reduce stock based on SELL QTY (not LO QTY)
    try {
      const stockResult = await reduceStockBySellQty(pickList._id);
      
      pickList.stockReduced = true;
      pickList.stockReducedAt = new Date();
      pickList.stockReductionError = null;

      await pickList.save();

      console.log('✅ Pick list approved and stock reduced:', pickList.pickListNumber);

      return successResponse(res, 200, 'Pick list approved and stock reduced successfully', {
        pickList,
        stockReduction: stockResult
      });
    } catch (stockError) {
      console.error('❌ Stock reduction failed during approval:', stockError.message);
      
      // Still approve but mark stock reduction as failed
      pickList.stockReductionError = stockError.message;
      await pickList.save();

      return successResponse(res, 200, 'Pick list approved but stock reduction failed', {
        pickList,
        stockReductionError: stockError.message
      });
    }
  } catch (error) {
    next(error);
  }
};

/**
 * Reject pick list
 * POST /api/picklists-extracted/:id/reject
 */
export const rejectPickList = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const userId = req.user?._id || req.body.rejectedBy;

    const pickList = await PickListExtracted.findById(id);
    
    if (!pickList) {
      return errorResponse(res, 404, 'Pick list not found');
    }

    if (pickList.approvalStatus === 'approved') {
      return errorResponse(res, 400, 'Cannot reject an already approved pick list');
    }

    pickList.approvalStatus = 'rejected';
    pickList.approvedBy = userId;
    pickList.approvalNotes = reason || 'Rejected by admin';
    
    await pickList.save();

    console.log('❌ Pick list rejected:', pickList.pickListNumber);

    return successResponse(res, 200, 'Pick list rejected', pickList);
  } catch (error) {
    next(error);
  }
};

/**
 * Get RGB items from approved pick lists (for RGB Reconciliation)
 * GET /api/picklists-extracted/rgb-items
 * This fetches from BOTH PickListExtracted (approved) AND regular PickList (confirmed)
 */
export const getRGBItemsForReconciliation = async (req, res, next) => {
  try {
    const { 
      startDate, 
      endDate, 
      vehicleNumber,
      isReconciled
    } = req.query;

    // Import PickList model for confirmed pick lists
    const PickList = (await import('../models/PickList.js')).default;

    // RGB keywords to identify RGB items
    const rgbKeywords = ['rgb', 'glass', 'bottle', 'returnable', '200ml', '300ml', 'rgb200', 'rgb300'];
    
    // Build query for date range and vehicle
    const dateQuery = {};
    if (startDate && endDate) {
      dateQuery.loadOutDate = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    const vehicleQuery = vehicleNumber ? { vehicleNumber: new RegExp(vehicleNumber, 'i') } : {};

    // 1. Fetch from PickListExtracted (approved ones with isRgb flag)
    const extractedQuery = {
      approvalStatus: 'approved',
      ...dateQuery,
      ...vehicleQuery
    };
    
    const extractedPickLists = await PickListExtracted.find(extractedQuery)
      .sort({ loadOutDate: -1 })
      .lean();

    // 2. Fetch from regular PickList (confirmed ones)
    const regularQuery = {
      isConfirmed: true,
      ...dateQuery,
      ...vehicleQuery
    };
    
    const regularPickLists = await PickList.find(regularQuery)
      .sort({ loadOutDate: -1 })
      .lean();

    // Helper function to check if item is RGB
    const isRgbItem = (item) => {
      // If isRgb flag is explicitly set, use it
      if (item.isRgb === true) return true;
      if (item.isRgb === false) return false;
      
      // Otherwise, check by keywords in item name or code
      const itemName = (item.itemName || item.name || '').toLowerCase();
      const itemCode = (item.itemCode || item.productCode || '').toLowerCase();
      const category = (item.category || '').toLowerCase();
      
      return rgbKeywords.some(keyword => 
        itemName.includes(keyword) || 
        itemCode.includes(keyword) || 
        category.includes(keyword)
      );
    };

    // Process extracted pick lists
    const extractedRgbData = extractedPickLists
      .filter(pl => pl.items?.some(item => isRgbItem(item)))
      .map(pl => ({
        _id: pl._id,
        pickListNumber: pl.pickListNumber,
        vehicleNumber: pl.vehicleNumber,
        loadOutDate: pl.loadOutDate,
        salesMan: pl.salesMan,
        route: pl.route,
        approvalStatus: pl.approvalStatus,
        approvedAt: pl.approvedAt,
        isReconciled: pl.isReconciled,
        source: 'extracted',
        items: pl.items.map(item => ({
          ...item,
          isRgb: isRgbItem(item)
        })),
        totalItems: pl.items?.length || 0,
        totalRgbItems: pl.items?.filter(item => isRgbItem(item)).length || 0
      }));

    // Process regular pick lists
    const regularRgbData = regularPickLists
      .filter(pl => pl.items?.some(item => isRgbItem(item)))
      .map(pl => ({
        _id: pl._id,
        pickListNumber: pl.pickListNumber || pl.loadOutNumber,
        vehicleNumber: pl.vehicleNumber,
        loadOutDate: pl.loadOutDate,
        salesMan: pl.salesMan,
        route: pl.route,
        approvalStatus: 'confirmed', // Confirmed pick lists are treated as approved
        confirmedAt: pl.confirmedAt,
        isReconciled: pl.isReconciled,
        source: 'picklist',
        items: pl.items.map(item => ({
          ...item,
          isRgb: isRgbItem(item)
        })),
        totalItems: pl.items?.length || 0,
        totalRgbItems: pl.items?.filter(item => isRgbItem(item)).length || 0
      }));

    // Combine both sources (avoid duplicates by pickListNumber)
    const seenNumbers = new Set();
    const combinedData = [];
    
    // Add extracted first (higher priority)
    for (const pl of extractedRgbData) {
      if (!seenNumbers.has(pl.pickListNumber)) {
        seenNumbers.add(pl.pickListNumber);
        combinedData.push(pl);
      }
    }
    
    // Add regular pick lists
    for (const pl of regularRgbData) {
      if (!seenNumbers.has(pl.pickListNumber)) {
        seenNumbers.add(pl.pickListNumber);
        combinedData.push(pl);
      }
    }

    // Sort by date
    combinedData.sort((a, b) => new Date(b.loadOutDate) - new Date(a.loadOutDate));

    return successResponse(res, 200, 'RGB items retrieved successfully', combinedData);
  } catch (error) {
    next(error);
  }
};

/**
 * Get pending pick lists for approval
 * GET /api/picklists-extracted/pending
 */
export const getPendingPickLists = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;

    const [pickLists, total] = await Promise.all([
      PickListExtracted.find({ approvalStatus: 'pending' })
        .sort({ extractedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PickListExtracted.countDocuments({ approvalStatus: 'pending' })
    ]);

    const pagination = {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    };

    return res.status(200).json({
      success: true,
      message: 'Pending pick lists retrieved',
      data: pickLists,
      pagination
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Helper: Enrich items with RGB status based on product category
 */
async function enrichItemsWithRGBStatus(items) {
  const enrichedItems = [];
  
  // RGB categories/keywords
  const rgbKeywords = ['rgb', 'returnable', 'glass', 'bottle', 'refillable'];
  
  for (const item of items) {
    let isRgb = item.isRgb || false;
    
    // Check if already marked as RGB
    if (!isRgb && item.itemCode) {
      // Try to find product in database
      const product = await Product.findOne({
        $or: [
          { code: item.itemCode },
          { code: new RegExp(item.itemCode, 'i') }
        ]
      });
      
      if (product) {
        // Check product type/category for RGB
        const productType = (product.type || '').toLowerCase();
        const productCategory = (product.category || '').toLowerCase();
        const productName = (product.brandFullName || product.name || '').toLowerCase();
        
        isRgb = rgbKeywords.some(keyword => 
          productType.includes(keyword) || 
          productCategory.includes(keyword) ||
          productName.includes(keyword)
        );
      }
    }
    
    // Also check item categories from PDF
    if (!isRgb) {
      const cat1 = (item.category1 || '').toLowerCase();
      const cat2 = (item.category2 || '').toLowerCase();
      
      isRgb = rgbKeywords.some(keyword => 
        cat1.includes(keyword) || cat2.includes(keyword)
      );
    }
    
    enrichedItems.push({
      ...item,
      isRgb
    });
  }
  
  return enrichedItems;
}

/**
 * Get all extracted pick lists
 * GET /api/picklists-extracted
 */
export const getAllPickLists = async (req, res, next) => {
  try {
    const filters = {
      active: req.query.active !== undefined ? req.query.active === 'true' : undefined,
      vehicleNumber: req.query.vehicleNumber,
      salesMan: req.query.salesMan,
      loadoutType: req.query.loadoutType,
      approvalStatus: req.query.approvalStatus,
      search: req.query.search
    };

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;

    // Build query
    const query = {};
    
    if (filters.active !== undefined) {
      query.active = filters.active;
    }

    if (filters.vehicleNumber) {
      query.vehicleNumber = new RegExp(filters.vehicleNumber, 'i');
    }

    if (filters.salesMan) {
      query.salesMan = new RegExp(filters.salesMan, 'i');
    }

    if (filters.loadoutType) {
      query.loadoutType = new RegExp(filters.loadoutType, 'i');
    }

    // Filter by approval status
    if (filters.approvalStatus && ['pending', 'approved', 'rejected'].includes(filters.approvalStatus)) {
      query.approvalStatus = filters.approvalStatus;
    }

    if (filters.search) {
      query.$or = [
        { pickListNumber: new RegExp(filters.search, 'i') },
        { loadoutNumber: new RegExp(filters.search, 'i') },
        { vehicleNumber: new RegExp(filters.search, 'i') },
        { salesMan: new RegExp(filters.search, 'i') },
        { route: new RegExp(filters.search, 'i') }
      ];
    }

    const [pickLists, total] = await Promise.all([
      PickListExtracted.find(query)
        .sort({ loadOutDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PickListExtracted.countDocuments(query)
    ]);

    const pagination = {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    };

    return res.status(200).json({
      success: true,
      message: 'Pick lists retrieved successfully',
      data: pickLists,
      pagination
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get pick list by ID
 * GET /api/picklists-extracted/:id
 */
export const getPickListById = async (req, res, next) => {
  try {
    const pickList = await PickListExtracted.findById(req.params.id);
    
    if (!pickList) {
      return errorResponse(res, 404, 'Pick list not found');
    }

    return successResponse(res, 200, 'Pick list retrieved successfully', pickList);
  } catch (error) {
    next(error);
  }
};

/**
 * Get pick list by pick list number
 * GET /api/picklists-extracted/number/:pickListNumber
 */
export const getPickListByNumber = async (req, res, next) => {
  try {
    const pickList = await PickListExtracted.findOne({ 
      pickListNumber: req.params.pickListNumber 
    });
    
    if (!pickList) {
      return errorResponse(res, 404, 'Pick list not found');
    }

    return successResponse(res, 200, 'Pick list retrieved successfully', pickList);
  } catch (error) {
    next(error);
  }
};

/**
 * Update pick list
 * PUT /api/picklists-extracted/:id
 */
export const updatePickList = async (req, res, next) => {
  try {
    const pickList = await PickListExtracted.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );

    if (!pickList) {
      return errorResponse(res, 404, 'Pick list not found');
    }

    return successResponse(res, 200, 'Pick list updated successfully', pickList);
  } catch (error) {
    next(error);
  }
};

/**
 * Delete pick list
 * DELETE /api/picklists-extracted/:id
 */
export const deletePickList = async (req, res, next) => {
  try {
    const pickList = await PickListExtracted.findByIdAndDelete(req.params.id);

    if (!pickList) {
      return errorResponse(res, 404, 'Pick list not found');
    }

    return successResponse(res, 200, 'Pick list deleted successfully', pickList);
  } catch (error) {
    next(error);
  }
};

/**
 * Get pick list statistics
 * GET /api/picklists-extracted/stats/summary
 */
export const getPickListStats = async (req, res, next) => {
  try {
    // Get totals
    const stats = await PickListExtracted.aggregate([
      {
        $group: {
          _id: null,
          totalPickLists: { $sum: 1 },
          totalItems: { $sum: '$totalItems' },
          totalLoQty: { $sum: '$totalLoQty' },
          totalSellQty: { $sum: '$totalSellQty' },
          totalLoadInQty: { $sum: '$totalLoadInQty' },
          totalMRP: { $sum: '$totalMRP' },
          totalExpectedCollection: { $sum: '$expectedCollection' },
          totalCollected: { $sum: '$totalCollected' },
          uniqueVehicles: { $addToSet: '$vehicleNumber' },
          uniqueSalesMen: { $addToSet: '$salesMan' }
        }
      },
      {
        $project: {
          _id: 0,
          totalPickLists: 1,
          totalItems: 1,
          totalLoQty: { $round: ['$totalLoQty', 2] },
          totalSellQty: { $round: ['$totalSellQty', 2] },
          totalLoadInQty: { $round: ['$totalLoadInQty', 2] },
          totalMRP: { $round: ['$totalMRP', 2] },
          totalExpectedCollection: { $round: ['$totalExpectedCollection', 2] },
          totalCollected: { $round: ['$totalCollected', 2] },
          uniqueVehicles: { $size: '$uniqueVehicles' },
          uniqueSalesMen: { $size: '$uniqueSalesMen' }
        }
      }
    ]);

    // Get approval status counts
    const statusCounts = await PickListExtracted.aggregate([
      {
        $group: {
          _id: '$approvalStatus',
          count: { $sum: 1 }
        }
      }
    ]);

    const approvalStats = {
      pending: 0,
      approved: 0,
      rejected: 0
    };
    
    statusCounts.forEach(item => {
      if (item._id && approvalStats.hasOwnProperty(item._id)) {
        approvalStats[item._id] = item.count;
      } else if (!item._id) {
        // Old records without approvalStatus are considered pending
        approvalStats.pending += item.count;
      }
    });

    return successResponse(res, 200, 'Statistics retrieved successfully', {
      ...(stats[0] || {}),
      approvalStats
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Manually reduce stock for pick list
 * POST /api/picklists-extracted/:id/reduce-stock
 */
export const manualReduceStock = async (req, res, next) => {
  try {
    const result = await reduceStockForPickList(req.params.id);
    return successResponse(res, 200, result.message, result);
  } catch (error) {
    next(error);
  }
};

/**
 * Reverse stock reduction
 * POST /api/picklists-extracted/:id/reverse-stock
 */
export const reverseStock = async (req, res, next) => {
  try {
    const result = await reverseStockReduction(req.params.id);
    return successResponse(res, 200, result.message, result);
  } catch (error) {
    next(error);
  }
};

/**
 * Process RGB returns
 * POST /api/picklists-extracted/:id/rgb-returns
 */
export const processRGBReturnsHandler = async (req, res, next) => {
  try {
    const { driverId, returnedFullCrates, returnedEmptyCrates } = req.body;
    
    if (!driverId) {
      return errorResponse(res, 400, 'Driver ID is required');
    }
    
    const rgbData = {
      pickListId: req.params.id,
      driverId,
      returnedFullCrates: parseInt(returnedFullCrates) || 0,
      returnedEmptyCrates: parseInt(returnedEmptyCrates) || 0
    };
    
    const result = await processRGBReturns(rgbData);
    return successResponse(res, 200, 'RGB returns processed successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * Get RGB tracking records
 * GET /api/picklists-extracted/rgb-tracking
 */
export const getRGBTracking = async (req, res, next) => {
  try {
    const filters = {
      driverId: req.query.driverId,
      status: req.query.status,
      startDate: req.query.startDate,
      endDate: req.query.endDate
    };
    
    const records = await getRGBTrackingRecords(filters);
    return successResponse(res, 200, 'RGB tracking records retrieved', records);
  } catch (error) {
    next(error);
  }
};

/**
 * Get RGB tracking by ID
 * GET /api/picklists-extracted/rgb-tracking/:id
 */
export const getRGBTrackingByIdHandler = async (req, res, next) => {
  try {
    const record = await getRGBTrackingById(req.params.id);
    return successResponse(res, 200, 'RGB tracking record retrieved', record);
  } catch (error) {
    next(error);
  }
};

/**
 * Verify RGB returns
 * POST /api/picklists-extracted/rgb-tracking/:id/verify
 */
export const verifyRGBReturnsHandler = async (req, res, next) => {
  try {
    const { verifiedById } = req.body;
    
    if (!verifiedById) {
      return errorResponse(res, 400, 'Verified by ID is required');
    }
    
    const result = await verifyRGBReturns(req.params.id, verifiedById);
    return successResponse(res, 200, 'RGB returns verified successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * Settle RGB returns
 * POST /api/picklists-extracted/rgb-tracking/:id/settle
 */
export const settleRGBReturnsHandler = async (req, res, next) => {
  try {
    const result = await settleRGBReturns(req.params.id);
    return successResponse(res, 200, 'RGB returns settled successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * Get RGB statistics
 * GET /api/picklists-extracted/rgb-tracking/stats/summary
 */
export const getRGBStats = async (req, res, next) => {
  try {
    const filters = {
      driverId: req.query.driverId,
      startDate: req.query.startDate,
      endDate: req.query.endDate
    };
    
    const stats = await getRGBStatistics(filters);
    return successResponse(res, 200, 'RGB statistics retrieved', stats);
  } catch (error) {
    next(error);
  }
};

/**
 * Reconcile pick list with collection
 * POST /api/picklists-extracted/:id/reconcile
 */
export const reconcilePickListHandler = async (req, res, next) => {
  try {
    const { collectionId } = req.body;
    
    if (!collectionId) {
      return errorResponse(res, 400, 'Collection ID is required');
    }
    
    const result = await reconcilePickList(req.params.id, collectionId);
    return successResponse(res, 200, 'Reconciliation completed successfully', result);
  } catch (error) {
    next(error);
  }
};

/**
 * Get reconciliation reports
 * GET /api/picklists-extracted/reconciliation/reports
 */
export const getReconciliationReportsHandler = async (req, res, next) => {
  try {
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      vehicleNumber: req.query.vehicleNumber,
      varianceStatus: req.query.varianceStatus
    };
    
    const reports = await getReconciliationReports(filters);
    return successResponse(res, 200, 'Reconciliation reports retrieved', reports);
  } catch (error) {
    next(error);
  }
};

/**
 * Get reconciliation statistics
 * GET /api/picklists-extracted/reconciliation/stats
 */
export const getReconciliationStatsHandler = async (req, res, next) => {
  try {
    const filters = {
      startDate: req.query.startDate,
      endDate: req.query.endDate
    };
    
    const stats = await getReconciliationStatistics(filters);
    return successResponse(res, 200, 'Reconciliation statistics retrieved', stats);
  } catch (error) {
    next(error);
  }
};

/**
 * Get variance breakdown
 * GET /api/picklists-extracted/:id/variance-breakdown
 */
export const getVarianceBreakdownHandler = async (req, res, next) => {
  try {
    const breakdown = await getVarianceBreakdown(req.params.id);
    return successResponse(res, 200, 'Variance breakdown retrieved', breakdown);
  } catch (error) {
    next(error);
  }
};
