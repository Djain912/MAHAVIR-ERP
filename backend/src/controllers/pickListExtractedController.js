/**
 * PickList Extracted Controller v2.0
 * Handles HTTP requests for extracted pick list operations
 * Updated: Added approval workflow before stock deduction
 */

import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import PickListExtracted from '../models/PickListExtracted.js';
import PickList from '../models/PickList.js';
import Product from '../models/Product.js';
import Driver from '../models/Driver.js';
import { successResponse, errorResponse } from '../utils/response.js';
import { reduceStockForPickList, reverseStockReduction, validateStockForPickList as validateStockService } from '../services/stockService.js';
import { initializeRgbTracking } from '../services/bottleTrackingService.js';
import { processRGBReturns, getRGBTrackingRecords, getRGBTrackingById, verifyRGBReturns, settleRGBReturns, getRGBStatistics } from '../services/rgbTrackingService.js';
import { reconcilePickList, getReconciliationReports, getReconciliationStatistics, getVarianceBreakdown } from '../services/reconciliationService.js';
import DriverLoad from '../models/DriverLoad.js';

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
    // Use advanced extraction script with PDF footer totals support
    const pythonScript = path.join(__dirname, '../../extract_picklist_advanced.py');
    
    // Try to use venv Python first, fall back to system Python
    const isWindows = process.platform === 'win32';
    const venvPython = isWindows 
      ? path.join(__dirname, '../../venv/Scripts/python.exe')
      : path.join(__dirname, '../../venv/bin/python');
    
    // Use system Python if venv doesn't exist - use 'py' on Windows (Python Launcher)
    const systemPython = isWindows ? 'py' : 'python';
    const pythonPath = fs.existsSync(venvPython) ? venvPython : systemPython;

    console.log('[PDF] Extracting:', pdfPath);
    console.log('[PDF] Python:', pythonPath);

    // ── Fast path: persistent Python server (pdfplumber pre-loaded, no cold-start) ──
    let extractedData;
    try {
      const resp = await fetch('http://127.0.0.1:7001/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: pdfPath }),
        signal: AbortSignal.timeout(30000)
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`Picklist server returned ${resp.status}: ${errText}`);
      }
      extractedData = await resp.json();
      console.log('[PDF] Fast-path extract via picklist server');
    } catch (fetchErr) {
      // ── Fallback: spawn a fresh Python process (original behaviour) ──────────
      console.warn('[PDF] Picklist server unavailable, falling back to spawn:', fetchErr.message);
      extractedData = await new Promise((resolve, reject) => {
        const python = spawn(pythonPath, [pythonScript, pdfPath]);
        let dataString = '';
        let errorString = '';
        python.stdout.on('data', d => { dataString += d.toString(); });
        python.stderr.on('data', d => { errorString += d.toString(); });
        python.on('close', code => {
          if (code !== 0) return reject(new Error(errorString || 'Python extraction failed'));
          try { resolve(JSON.parse(dataString)); } catch (e) { reject(e); }
        });
      });
    }

    console.log('[OK] Extracted data:', extractedData.pickListNumber);
    console.log('[INFO] Summary Fields:', {
      totalItems: extractedData.totalItems,
      expectedCollection: extractedData.expectedCollection,
      totalCollected: extractedData.totalCollected,
      pdfTotalItems: extractedData.pdfTotalItems
    });

    // Log PDF TOTALS - these should match the footer of the PDF
    console.log('[PDF TOTALS] From Python extraction:', {
      totalLoQty: extractedData.totalLoQty,
      totalSellQty: extractedData.totalSellQty,
      totalLoadInQty: extractedData.totalLoadInQty,
      pdfTotalLoQty: extractedData.pdfTotalLoQty,
      pdfTotalSellQty: extractedData.pdfTotalSellQty,
      pdfTotalLoadInQty: extractedData.pdfTotalLoadInQty
    });

    // Enrich items with isRgb flag based on product category
    if (extractedData.items && extractedData.items.length > 0) {
      const enrichedItems = await enrichItemsWithRGBStatus(extractedData.items);
      extractedData.items = enrichedItems;

      // Calculate RGB summary
      const rgbItems = enrichedItems.filter(item => item.isRgb);
      extractedData.totalRgbItems = rgbItems.length;
      extractedData.totalNonRgbItems = enrichedItems.length - rgbItems.length;
    }

    // Check if pick list already exists (by unique loadout number)
    const existing = await PickListExtracted.findOne({
      loadoutNumber: extractedData.loadoutNumber
    });

    if (existing) {
      // Update existing picklist instead of throwing error
      console.log('[WARN] Pick list with loadout number already exists, updating:', extractedData.loadoutNumber);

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
    console.log('[INFO] Pick list saved with PENDING approval status');

    return successResponse(res, 201, 'Pick list extracted successfully. Awaiting admin approval before stock deduction.', {
      pickList,
      note: 'Stock will be deducted only after admin approval'
    });

  } catch (error) {
    next(error);
  }
};

/**
 * Validate stock availability for a pick list (without reducing)
 * GET /api/picklists-extracted/:id/validate-stock
 * 
 * Use this before approval to check if all items have sufficient stock
 */
export const validateStockForPickList = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    const pickList = await PickListExtracted.findById(id);
    
    if (!pickList) {
      return errorResponse(res, 404, 'Pick list not found');
    }
    
    // Import Product model
    const Product = (await import('../models/Product.js')).default;
    
    const validItems = [];
    const insufficientItems = [];
    const missingProducts = [];
    
    for (const item of pickList.items) {
      // Skip items with no sellQty
      if (!item.sellQty || item.sellQty <= 0) {
        validItems.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          required: 0,
          status: 'skipped',
          reason: 'No sales quantity'
        });
        continue;
      }
      
      const actualCode = item.itemName || item.itemCode.split('.').pop();
      
      // Find product by code (may have duplicates)
      let product = await Product.findOne({ code: actualCode });
      
      // Check if there are multiple products with same code (e.g., KNW115)
      const productCount = await Product.countDocuments({ code: actualCode });
      
      if (productCount > 1 && item.mrp) {
        // Multiple products with same code - use MRP to disambiguate
        console.log(`🔍 Validation: Multiple products found for code "${actualCode}" - using MRP`);
        
        const itemMrpString = String(item.mrp).replace(/[^\d.]/g, '');
        const itemMrp = parseFloat(itemMrpString) || 0;
        
        if (itemMrp > 0) {
          const allProducts = await Product.find({ code: actualCode });
          
          product = allProducts.find(p => {
            const productMrpString = String(p.mrp || '').replace(/[^\d.]/g, '');
            const productMrp = parseFloat(productMrpString) || 0;
            return Math.abs(productMrp - itemMrp) < 0.01;
          });
          
          if (product) {
            console.log(`✅ Validation matched by CODE + MRP: ${actualCode} + ₹${itemMrp} → ${product.brand}`);
          } else {
            console.warn(`⚠️  Validation: No product for code "${actualCode}" with MRP ₹${itemMrp}`);
            product = allProducts[0]; // Fallback to first
          }
        }
      }
      
      if (!product) {
        // Fallback: try regex for slash-separated codes
        product = await Product.findOne({ 
          $or: [
            { code: { $regex: `^${actualCode}/`, $options: 'i' } },
            { code: { $regex: `/${actualCode}$`, $options: 'i' } }
          ]
        });
      }
      
      if (!product) {
        missingProducts.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          required: item.sellQty
        });
        continue;
      }
      
      // Get available stock from Product.quantity
      const availableStock = Math.round((product.quantity || 0) * 100) / 100;
      const requiredStock = Math.round(item.sellQty * 100) / 100;
      
      if (availableStock >= requiredStock) {
        validItems.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          required: requiredStock,
          available: availableStock,
          status: 'sufficient'
        });
      } else {
        insufficientItems.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          required: requiredStock,
          available: availableStock,
          shortage: Math.round((requiredStock - availableStock) * 100) / 100
        });
      }
    }
    
    const canApprove = insufficientItems.length === 0 && missingProducts.length === 0;
    
    return successResponse(res, 200, canApprove ? 'All items have sufficient stock' : 'Some items have insufficient stock', {
      pickListNumber: pickList.pickListNumber,
      canApprove,
      summary: {
        totalItems: pickList.items.length,
        validItems: validItems.length,
        insufficientItems: insufficientItems.length,
        missingProducts: missingProducts.length
      },
      validItems,
      insufficientItems,
      missingProducts
    });
    
  } catch (error) {
    next(error);
  }
};

/**
 * Approve pick list and reduce stock
 * POST /api/picklists-extracted/:id/approve
 * 
 * IMPORTANT: Will NOT approve if ANY item has insufficient stock
 * NOTE: Stock is NOT deducted here - it is deducted ONLY when driver load is FINALIZED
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

    // VALIDATE stock availability ONLY - NO DEDUCTION
    // Stock will be deducted when the driver load is FINALIZED
    const stockResult = await validateStockService(pickList._id);
    
    // If stock validation failed, DO NOT approve
    if (!stockResult.success) {
      console.log('[BLOCKED] Pick list approval blocked due to insufficient stock:', pickList.pickListNumber);
      
      // Return detailed error with insufficient items
      return errorResponse(res, 400, stockResult.message, {
        pickListNumber: pickList.pickListNumber,
        insufficientStockItems: stockResult.insufficientStockItems,
        suggestion: stockResult.suggestion || 'Please add stock for the listed items before approving'
      });
    }
    
    // Stock validation passed - NOW approve the picklist
    // NOTE: stockReduced = false because we only VALIDATE at approval, DEDUCT at finalize
    pickList.approvalStatus = 'approved';
    pickList.approvedAt = new Date();
    pickList.approvedBy = userId;
    pickList.approvalNotes = notes || '';
    pickList.stockReduced = false;  // NOT reduced yet - will be done on load finalize
    pickList.stockValidatedAt = new Date();  // Track when validation was done
    pickList.stockReductionError = null;

    await pickList.save();

    console.log('[OK] Pick list approved (stock validated, NOT deducted yet):', pickList.pickListNumber);

    // Initialize RGB bottle tracking
    let rgbTrackingResult = null;
    try {
      if (pickList.salesMan) {
        // Find driver by salesMan name
        const driver = await Driver.findOne({ name: pickList.salesMan });
        
        if (driver) {
          rgbTrackingResult = await initializeRgbTracking(pickList._id, driver._id);
          console.log('[OK] RGB bottle tracking initialized for driver:', driver.name);
        } else {
          console.warn('[WARN] Driver not found for salesMan:', pickList.salesMan);
        }
      }
    } catch (rgbError) {
      console.error('[ERROR] Failed to initialize RGB tracking:', rgbError.message);
      // Don't fail the approval if RGB tracking initialization fails
    }

    return successResponse(res, 200, 'Pick list approved (stock will be deducted when load is finalized)', {
      pickList,
      stockValidation: stockResult,
      rgbTracking: rgbTrackingResult?.rgbBottleTracking
    });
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

    console.log('[INFO] Pick list rejected:', pickList.pickListNumber);

    return successResponse(res, 200, 'Pick list rejected', pickList);
  } catch (error) {
    next(error);
  }
};

/**
 * FAST: Approve pick list AND assign driver in ONE operation
 * POST /api/picklists-extracted/:id/quick-assign
 * 
 * Combines approve + driver assignment in single API call
 * Saves 1-2 seconds vs making 2 separate API calls
 */
export const quickApproveAndAssign = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { driverId, notes } = req.body;
    const userId = req.user?._id;

    if (!driverId) {
      return errorResponse(res, 400, 'Driver ID is required');
    }

    // Import models dynamically to avoid circular dependency
    const Driver = (await import('../models/Driver.js')).default;
    const DriverLoad = (await import('../models/DriverLoad.js')).default;

    const pickList = await PickListExtracted.findById(id);
    
    if (!pickList) {
      return errorResponse(res, 404, 'Pick list not found');
    }

    // Skip validation if already approved
    if (pickList.approvalStatus !== 'approved') {
      // Validate stock first
      const stockResult = await validateStockService(id);
      
      if (!stockResult.success) {
        return errorResponse(res, 400, stockResult.message, {
          insufficientStockItems: stockResult.insufficientStockItems
        });
      }

      // Approve the picklist
      pickList.approvalStatus = 'approved';
      pickList.approvedAt = new Date();
      pickList.approvedBy = userId;
      pickList.approvalNotes = notes || '';
      pickList.stockReduced = false;
      pickList.stockValidatedAt = new Date();
      await pickList.save();
      
      console.log('[FAST] Pick list approved:', pickList.pickListNumber);
    }

    // Validate driver
    const driver = await Driver.findById(driverId);
    if (!driver) {
      return errorResponse(res, 404, 'Driver not found');
    }

    // Check if already in a draft
    const existingDraft = await DriverLoad.findOne({
      pickListId: pickList._id,
      status: 'Draft'
    });

    if (existingDraft) {
      return errorResponse(res, 400, `Already in draft for ${existingDraft.driverName}`);
    }

    // Create driver load
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const driverLoad = new DriverLoad({
      driverId,
      driverName: driver.name,
      driverPhone: driver.phone,
      loadDate: new Date(),
      scheduledDate: today,
      pickListId: pickList._id,
      pickListNumber: pickList.pickListNumber,
      vehicleNumber: pickList.vehicleNumber,
      route: pickList.route,
      status: 'Draft',
      isDraft: true,
      createdBy: userId
    });

    // Copy picklist items
    driverLoad.pickListItems = pickList.items.map(item => ({
      itemCode: item.itemCode,
      itemName: item.itemName,
      fullItemCode: item.fullItemCode,
      category1: item.category1,
      category2: item.category2,
      mrp: item.mrp,
      loQty: item.loQty,
      sellQty: item.sellQty,
      totalLoadInQty: item.totalLoadInQty,
      isRgb: item.isRgb
    }));

    // Set totals from PDF
    driverLoad.pickListTotals = {
      totalItems: pickList.totalItems || pickList.items.length,
      totalLoQty: pickList.totalLoQty || 0,
      totalSellQty: pickList.totalSellQty || 0,
      totalLoadInQty: pickList.totalLoadInQty || 0,
      totalMrpValue: pickList.expectedCollection || 0,
      totalCollected: pickList.totalCollected || 0,
      rgbItems: pickList.items.filter(i => i.isRgb).length,
      rgbTotalSellQty: pickList.rgbTotalSellQty || 0
    };

    // Retry up to 5 times on loadNumber duplicate key collision
    let saveRetries = 5;
    while (true) {
      try {
        await driverLoad.save();
        break;
      } catch (err) {
        if (err.code === 11000 && err.message.includes('loadNumber') && saveRetries > 1) {
          saveRetries--;
          driverLoad.loadNumber = undefined; // trigger pre-save regeneration
        } else {
          throw err;
        }
      }
    }

    console.log(`[FAST] Driver ${driver.name} assigned to ${pickList.pickListNumber} (DRAFT)`);

    return successResponse(res, 200, `Approved & assigned to ${driver.name} (DRAFT)`, {
      pickList,
      driverLoad: await DriverLoad.findById(driverLoad._id)
        .populate('driverId', 'name phone')
    });

  } catch (error) {
    next(error);
  }
};

/**
 * Re-extract data from PDF
 * POST /api/picklists-extracted/:id/re-extract
 * Updates expectedCollection, totalCollected and other fields from PDF
 */
export const reExtractPickList = async (req, res, next) => {
  try {
    const { id } = req.params;

    const pickList = await PickListExtracted.findById(id);
    
    if (!pickList) {
      return errorResponse(res, 404, 'Pick list not found');
    }

    // Check if PDF file exists
    const pdfPath = pickList.filePath;
    if (!pdfPath) {
      return errorResponse(res, 400, 'PDF file path not found');
    }

    const fs = await import('fs');
    if (!fs.existsSync(pdfPath)) {
      return errorResponse(res, 400, 'PDF file not found on disk');
    }

    console.log(`[INFO] Re-extracting pick list: ${pickList.pickListNumber}`);
    console.log(`[INFO] PDF Path: ${pdfPath}`);

    // Re-extract using Python script
    const pythonScript = path.join(__dirname, '../../extract_picklist_advanced.py');
    const isWindows = process.platform === 'win32';
    const systemPython = isWindows ? 'py' : 'python';
    
    return new Promise((resolve, reject) => {
      const python = spawn(systemPython, [pythonScript, pdfPath]);
      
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
          console.error('[ERR] Python re-extraction failed:', errorString);
          return errorResponse(res, 500, 'Re-extraction failed', { error: errorString });
        }

        try {
          const extractedData = JSON.parse(dataString);
          
          // Update fields
          pickList.expectedCollection = extractedData.expectedCollection || 0;
          pickList.totalCollected = extractedData.totalCollected || 0;
          
          // Update totals if available
          if (extractedData.totalLoQty) pickList.totalLOQty = extractedData.totalLoQty;
          if (extractedData.totalSellQty) pickList.totalSalesQty = extractedData.totalSellQty;
          if (extractedData.totalLoadInQty) pickList.totalLIQty = extractedData.totalLoadInQty;
          
          await pickList.save();

          console.log(`[OK] Re-extracted: Expected=${pickList.expectedCollection}, Collected=${pickList.totalCollected}`);

          return successResponse(res, 200, 'Pick list re-extracted successfully', pickList);
        } catch (parseError) {
          console.error('[ERR] Failed to parse extraction result:', parseError);
          return errorResponse(res, 500, 'Failed to parse extraction result');
        }
      });
    });
  } catch (error) {
    console.error('[ERR] Re-extract error:', error);
    next(error);
  }
};

/**
 * Get RGB items from pick lists (for RGB Reconciliation)
 * GET /api/picklists-extracted/rgb-items
 * RGB items are identified by Category1 === 'RGB' in the extracted PDF data
 */
export const getRGBItemsForReconciliation = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;

    // Build query for date range
    const dateQuery = {};
    if (startDate && endDate) {
      dateQuery.loadOutDate = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    // Fetch from PickList collection (where confirmed PDFs are stored)
    const pickLists = await PickList.find(dateQuery)
      .sort({ loadOutDate: -1, createdAt: -1 })
      .lean();

    console.log(`[RGB] Found ${pickLists.length} pick lists`);

    // Helper function to check if item is RGB based on category1 or category2 field from PDF
    // Category1 can be "RGB 200", "RGB 300", etc. - so check if it CONTAINS 'RGB'
    const isRgbItem = (item) => {
      const category1 = (item.category1 || '').toUpperCase().trim();
      const category2 = (item.category2 || '').toUpperCase().trim();
      return category1.includes('RGB') || category2.includes('RGB');
    };

    // Filter pick lists that have RGB items and extract only RGB items
    const rgbPickLists = pickLists
      .filter(pl => pl.items?.some(item => isRgbItem(item)))
      .map(pl => {
        // Get only RGB items from this pick list
        const rgbItems = pl.items.filter(item => isRgbItem(item));
        
        // Calculate totals for RGB items only
        const totalLoQty = rgbItems.reduce((sum, item) => sum + (parseFloat(item.loQty) || 0), 0);
        const totalSellQty = rgbItems.reduce((sum, item) => sum + (parseFloat(item.sellQty) || 0), 0);
        const totalLoadInQty = rgbItems.reduce((sum, item) => sum + (parseFloat(item.totLoadInQty) || 0), 0);
        
        return {
          _id: pl._id,
          pickListNumber: pl.loadoutNo || pl.pickListNumber,
          vehicleNumber: pl.vehicleNo || pl.vehicleNumber,
          loadOutDate: pl.loadOutDate,
          salesMan: pl.salesMan,
          route: pl.route,
          status: pl.status || 'confirmed',
          isReconciled: pl.isReconciled || false,
          // Only include RGB items (category1 === 'RGB')
          items: rgbItems.map(item => ({
            ...item,
            isRgb: true
          })),
          totalRgbItems: rgbItems.length,
          totalLoQty: totalLoQty,
          totalSellQty: totalSellQty,
          totalLoadInQty: totalLoadInQty
        };
      });

    console.log(`[RGB] Found ${rgbPickLists.length} pick lists with RGB category items`);
    
    // Log first pick list RGB items for debugging
    if (rgbPickLists.length > 0) {
      console.log(`[RGB] First pick list RGB items:`, rgbPickLists[0].items.map(i => i.itemCode));
    }

    return successResponse(res, 200, 'RGB items retrieved successfully', rgbPickLists);
  } catch (error) {
    console.error('[RGB] Error:', error);
    next(error);
  }
};;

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
      // Find product by code (may have duplicates)
      let product = await Product.findOne({ code: item.itemCode });
      
      // Check if there are multiple products with same code (e.g., KNW115)
      const productCount = await Product.countDocuments({ code: item.itemCode });
      
      if (productCount > 1 && item.mrp) {
        // Multiple products with same code - use MRP to disambiguate
        console.log(`🔍 Multiple products found for code "${item.itemCode}" - using MRP for disambiguation`);
        
        // Parse MRP from item (could be "RS. 18" or "18" or "₹18")
        const itemMrpString = String(item.mrp).replace(/[^\d.]/g, '');
        const itemMrp = parseFloat(itemMrpString) || 0;
        
        if (itemMrp > 0) {
          // Find product by exact code AND matching MRP
          const allProducts = await Product.find({ code: item.itemCode });
          
          product = allProducts.find(p => {
            const productMrpString = String(p.mrp || '').replace(/[^\d.]/g, '');
            const productMrp = parseFloat(productMrpString) || 0;
            return Math.abs(productMrp - itemMrp) < 0.01; // Allow small floating point difference
          });
          
          if (product) {
            console.log(`✅ Matched by CODE + MRP: ${item.itemCode} + ₹${itemMrp} → ${product.brand}`);
          } else {
            console.warn(`⚠️  No product found matching code "${item.itemCode}" with MRP ₹${itemMrp}`);
            // Fall back to first product found
            product = allProducts[0];
          }
        }
      }
      
      if (!product) {
        // Fallback: case-insensitive exact match
        product = await Product.findOne({
          code: new RegExp(`^${item.itemCode}$`, 'i')
        });
      }
      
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
    const pickList = await PickListExtracted.findById(req.params.id);

    if (!pickList) {
      return errorResponse(res, 404, 'Pick list not found');
    }

    // SAFEGUARD: Block deletion if picklist has been dispatched or has collection data
    if (pickList.dispatchId) {
      return errorResponse(res, 400, 'Cannot delete: Picklist has been dispatched. It is part of an active delivery.');
    }
    if (pickList.collectionId) {
      return errorResponse(res, 400, 'Cannot delete: Picklist has collection data linked. Cannot remove after cash collection.');
    }
    if (pickList.isReconciled) {
      return errorResponse(res, 400, 'Cannot delete: Picklist has been reconciled.');
    }

    // If stock was reduced, reverse it before deleting
    if (pickList.stockReduced) {
      try {
        await reverseStockReduction(pickList._id);
        console.log(`🔄 Reversed stock for picklist ${pickList.pickListNumber} before deletion`);
      } catch (stockErr) {
        console.error(`⚠️ Failed to reverse stock for ${pickList.pickListNumber}:`, stockErr.message);
        // Still proceed with deletion — stock can be manually adjusted
      }
    }

    // If linked to a draft DriverLoad, clean that up too
    if (pickList.driverLoadId) {
      try {
        const driverLoad = await DriverLoad.findById(pickList.driverLoadId);
        if (driverLoad && driverLoad.isDraft) {
          await DriverLoad.findByIdAndDelete(pickList.driverLoadId);
          console.log(`🗑️ Deleted draft DriverLoad ${driverLoad.loadNumber} linked to picklist`);
        } else if (driverLoad && !driverLoad.isDraft) {
          return errorResponse(res, 400, 'Cannot delete: Picklist is part of a finalized driver load.');
        }
      } catch (loadErr) {
        console.error(`⚠️ Error cleaning up DriverLoad:`, loadErr.message);
      }
    }

    // Delete the picklist
    await PickListExtracted.findByIdAndDelete(req.params.id);
    console.log(`🗑️ Deleted picklist: ${pickList.pickListNumber}`);

    return successResponse(res, 200, 'Pick list deleted successfully', { pickListNumber: pickList.pickListNumber });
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
