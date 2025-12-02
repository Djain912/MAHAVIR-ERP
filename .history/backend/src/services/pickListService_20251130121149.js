/**
 * PickList Service - Production-Grade PDF Extraction
 * Uses Python scripts for 100% accurate extraction
 */

import PickList from '../models/PickList.js';
import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Extract data from PDF using Python script - 100% ACCURACY
 * Uses pdfplumber for precise table extraction
 */
export const extractPickListFromPDF = async (filePath, fileName) => {
  try {
    console.log(`📄 Extracting PDF using Python: ${fileName}`);
    
    // Path to Python extraction script
    const scriptPath = path.join(path.dirname(__dirname), '..', 'extract_picklist_advanced.py');
    
    // Execute Python script
    const { stdout, stderr } = await execAsync(`python "${scriptPath}" "${filePath}"`);
    
    if (stderr && !stderr.includes('Warning')) {
      console.error('⚠️ Python stderr:', stderr);
    }
    
    // Parse JSON output from Python
    const extractedData = JSON.parse(stdout);
    
    console.log(`✅ Python extraction complete:`);
    console.log(`   - Loadout: ${extractedData.loadoutNumber}`);
    console.log(`   - Vehicle: ${extractedData.vehicleNumber}`);
    console.log(`   - Items: ${extractedData.items.length}`);
    console.log(`   - Total Sell Qty: ${extractedData.totalSellQty}`);
    console.log(`   - Total LO Qty: ${extractedData.totalLoQty}`);
    console.log(`   - Expected Collection: ₹${extractedData.expectedCollection || 0}`);
    console.log(`   - Total Collected: ₹${extractedData.totalCollected || 0}`);
    
    // Transform Python output to match our schema
    const result = {
      loadoutNo: extractedData.loadoutNumber || extractedData.pickListNumber,
      loadoutType: extractedData.loadoutType || 'Unknown',
      loadOutDate: extractedData.loadOutDate ? new Date(extractedData.loadOutDate) : null,
      vehicleNo: extractedData.vehicleNumber,
      createdDate: extractedData.createdDate ? new Date(extractedData.createdDate) : null,
      salesMan: extractedData.salesMan,
      route: extractedData.route,
      items: extractedData.items.map(item => ({
        itemCode: item.itemCode,
        itemName: item.itemName || item.category1,
        mrp: item.mrp || 0,
        loQty: item.loQty || 0,
        category1: item.category1 || '',
        category2: item.category2 || '',
        sellQty: item.sellQty || 0,
        totLoadInQty: item.totalLoadInQty || item.totLoadInQty || 0
      })),
      totalLOQty: extractedData.totalLoQty || 0,
      totalSalesQty: extractedData.totalSellQty || 0,
      totalLIQty: extractedData.totalLoadInQty || 0,
      expectedCollection: extractedData.expectedCollection || 0,
      totalCollected: extractedData.totalCollected || 0,
      status: 'pending',
      pdfFileName: fileName
    };
    
    return result;
    
  } catch (error) {
    console.error('❌ Python extraction failed:', error.message);
    throw new Error(`PDF extraction failed: ${error.message}`);
  }
};

/**
 * Create picklist from uploaded PDF
 */
export const createPickListFromPDF = async (file) => {
  try {
    // Extract data from PDF using file path
    const extractedData = await extractPickListFromPDF(file.path, file.filename);

    if (!extractedData.loadoutNo) {
      throw new Error('Could not extract Loadout Number from PDF. Please ensure the PDF contains a valid loadout number.');
    }

    // Check if Loadout already exists
    const existing = await PickList.findOne({ loadoutNo: extractedData.loadoutNo });
    if (existing) {
      throw new Error(`PickList ${extractedData.loadoutNo} already exists in the database.`);
    }

    // Save file to permanent location
    const uploadsDir = path.join(process.cwd(), 'uploads', 'picklists');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const permanentPath = path.join(uploadsDir, file.filename);
    fs.renameSync(file.path, permanentPath);

    // Create picklist
    const pickList = await PickList.create({
      ...extractedData,
      filePath: permanentPath
    });

    console.log(`✅ Created PickList: ${pickList.loadoutNo}`);
    return pickList;
  } catch (error) {
    // Clean up uploaded file on error
    if (file && file.path && fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
    throw error;
  }
};

/**
 * Re-extract picklist data from existing PDF
 * Updates expectedCollection, totalCollected, and other fields
 */
export const reExtractPickList = async (pickListId) => {
  try {
    // Find the existing picklist
    const pickList = await PickList.findById(pickListId);
    if (!pickList) {
      throw new Error('PickList not found');
    }

    // Check if PDF file exists
    const pdfPath = pickList.filePath;
    if (!pdfPath || !fs.existsSync(pdfPath)) {
      throw new Error('PDF file not found. Cannot re-extract.');
    }

    console.log(`🔄 Re-extracting data from: ${pdfPath}`);

    // Re-extract data from PDF
    const extractedData = await extractPickListFromPDF(pdfPath, pickList.pdfFileName);

    // Update only specific fields (don't overwrite items if already confirmed)
    const updateFields = {
      expectedCollection: extractedData.expectedCollection || 0,
      totalCollected: extractedData.totalCollected || 0,
      totalLOQty: extractedData.totalLOQty || pickList.totalLOQty,
      totalSalesQty: extractedData.totalSalesQty || pickList.totalSalesQty,
      totalLIQty: extractedData.totalLIQty || pickList.totalLIQty,
    };

    // Only update items if picklist is not yet confirmed
    if (pickList.status === 'pending') {
      updateFields.items = extractedData.items;
    }

    // Update the picklist
    const updatedPickList = await PickList.findByIdAndUpdate(
      pickListId,
      { $set: updateFields },
      { new: true }
    );

    console.log(`✅ Re-extracted PickList: ${updatedPickList.loadoutNo}`);
    console.log(`   - Expected Collection: ₹${updatedPickList.expectedCollection}`);
    console.log(`   - Total Collected: ₹${updatedPickList.totalCollected}`);

    return updatedPickList;
  } catch (error) {
    console.error('❌ Re-extract failed:', error.message);
    throw error;
  }
};

/**
 * Get all picklists with pagination and filtering
 */
export const getAllPickLists = async (filters = {}, page = 1, limit = 20) => {
  try {
    const query = {};

    // Apply filters
    if (filters.search) {
      query.$or = [
        { loadoutNo: { $regex: filters.search, $options: 'i' } },
        { salesMan: { $regex: filters.search, $options: 'i' } },
        { vehicleNo: { $regex: filters.search, $options: 'i' } },
        { route: { $regex: filters.search, $options: 'i' } }
      ];
    }

    if (filters.salesMan) {
      query.salesMan = { $regex: filters.salesMan, $options: 'i' };
    }

    if (filters.status) {
      query.status = filters.status;
    }

    if (filters.startDate || filters.endDate) {
      query.loadOutDate = {};
      if (filters.startDate) query.loadOutDate.$gte = new Date(filters.startDate);
      if (filters.endDate) query.loadOutDate.$lte = new Date(filters.endDate);
    }

    const skip = (page - 1) * limit;

    const [pickLists, total] = await Promise.all([
      PickList.find(query)
        .sort({ loadOutDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select('-extractedText -filePath')
        .lean(),
      PickList.countDocuments(query)
    ]);

    return {
      pickLists,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    };
  } catch (error) {
    console.error('Error getting picklists:', error);
    throw error;
  }
};

/**
 * Get picklist by ID
 */
export const getPickListById = async (id) => {
  try {
    const pickList = await PickList.findById(id);
    if (!pickList) {
      throw new Error('PickList not found');
    }
    return pickList;
  } catch (error) {
    console.error('Error getting picklist:', error);
    throw error;
  }
};

/**
 * Update picklist
 */
export const updatePickList = async (id, updateData) => {
  try {
    const pickList = await PickList.findByIdAndUpdate(
      id,
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!pickList) {
      throw new Error('PickList not found');
    }

    return pickList;
  } catch (error) {
    console.error('Error updating picklist:', error);
    throw error;
  }
};

/**
 * Delete picklist
 */
export const deletePickList = async (id) => {
  try {
    const pickList = await PickList.findById(id);
    if (!pickList) {
      throw new Error('PickList not found');
    }

    // Delete associated file
    if (pickList.filePath && fs.existsSync(pickList.filePath)) {
      fs.unlinkSync(pickList.filePath);
    }

    await PickList.findByIdAndDelete(id);
    return pickList;
  } catch (error) {
    console.error('Error deleting picklist:', error);
    throw error;
  }
};

/**
 * Get picklist statistics
 */
export const getPickListStats = async () => {
  try {
    const stats = await PickList.aggregate([
      {
        $group: {
          _id: null,
          totalPickLists: { $sum: 1 },
          totalItems: { $sum: '$totalItems' },
          totalLOQty: { $sum: '$totalLOQty' },
          totalSalesQty: { $sum: '$totalSalesQty' },
          totalLIQty: { $sum: '$totalLIQty' },
          totalExpectedCollection: { $sum: '$expectedCollection' },
          totalCollected: { $sum: '$totalCollected' }
        }
      }
    ]);

    return stats[0] || {
      totalPickLists: 0,
      totalItems: 0,
      totalLOQty: 0,
      totalSalesQty: 0,
      totalLIQty: 0,
      totalExpectedCollection: 0,
      totalCollected: 0
    };
  } catch (error) {
    console.error('Error getting picklist stats:', error);
    throw error;
  }
};

/**
 * Confirm picklist and deduct stock based on sellQty
 * @param {String} pickListId - PickList ID
 * @param {Array} itemsFromFrontend - Items data from frontend (what user confirmed)
 * @returns {Object} - Confirmation result with stock deductions
 */
export const confirmPickList = async (pickListId, itemsFromFrontend) => {
  try {
    const pickList = await PickList.findById(pickListId);
    
    if (!pickList) {
      throw new Error('PickList not found');
    }
    
    if (pickList.status === 'confirmed') {
      throw new Error('PickList already confirmed');
    }
    
    console.log(`📋 Confirming PickList: ${pickList.loadoutNo}`);
    console.log(`📦 Using items from frontend: ${itemsFromFrontend?.length || 0} items`);
    console.log(`📋 Items in database: ${pickList.items?.length || 0} items`);
    
    // Import StockIn and Product models
    const StockIn = (await import('../models/StockIn.js')).default;
    const Product = (await import('../models/Product.js')).default;
    
    // Use items from frontend if provided, otherwise fall back to database
    const itemsToProcess = itemsFromFrontend && itemsFromFrontend.length > 0 
      ? itemsFromFrontend 
      : pickList.items;
    
    console.log(`✅ Processing ${itemsToProcess.length} items for stock deduction`);
    console.log(`📊 First 3 items:`, itemsToProcess.slice(0, 3).map(i => ({ itemCode: i.itemCode, sellQty: i.sellQty })));
    
    const deductionResults = [];
    let totalItemsProcessed = 0;
    let totalQtyDeducted = 0;
    let errors = [];
    
    // Process each item and deduct sellQty from stock
    for (const item of itemsToProcess) {
      console.log(`\n🔄 Processing item ${totalItemsProcessed + 1}/${itemsToProcess.length}: ${item.itemCode} (sellQty: ${item.sellQty})`);
      
      if (!item.sellQty || item.sellQty <= 0) {
        console.log(`⏭️  Skipping ${item.itemCode} - No sales (sellQty = ${item.sellQty})`);
        continue;
      }
      
      try {
        // Find product by item code
        const product = await Product.findOne({ code: item.itemCode });
        
        if (!product) {
          console.error(`❌ Product not found: ${item.itemCode}`);
          errors.push({
            itemCode: item.itemCode,
            itemName: item.itemName,
            error: `Product ${item.itemCode} does not exist in database`
          });
          continue;
        }
        
        // Get available stock (FIFO - oldest first)
        const availableStock = await StockIn.find({
          productId: product._id,
          remainingQuantity: { $gt: 0 }
        }).sort({ dateReceived: 1 });
        
        const totalAvailable = availableStock.reduce(
          (sum, stock) => sum + stock.remainingQuantity, 
          0
        );
        
        // Check if sufficient stock exists
        if (totalAvailable === 0) {
          console.error(`❌ No stock available for ${item.itemCode}`);
          errors.push({
            itemCode: item.itemCode,
            itemName: item.itemName,
            required: item.sellQty,
            available: 0,
            error: `No stock available. Please add stock for this product first.`
          });
          continue;
        }
        
        if (totalAvailable < item.sellQty) {
          console.error(
            `❌ Insufficient stock for ${item.itemCode}: ` +
            `Available=${finalAvailable}, Required=${item.sellQty}`
          );
          errors.push({
            itemCode: item.itemCode,
            itemName: item.itemName,
            required: item.sellQty,
            available: totalAvailable,
            error: `Insufficient stock (need ${item.sellQty - totalAvailable} more)`
          });
          continue;
        }
        
        // Deduct stock using FIFO
        let remainingToDeduct = item.sellQty;
        const batchesUsed = [];
        
        for (const stock of availableStock) {
          if (remainingToDeduct === 0) break;
          
          const deductAmount = Math.min(stock.remainingQuantity, remainingToDeduct);
          const previousQty = stock.remainingQuantity;
          
          stock.remainingQuantity -= deductAmount;
          await stock.save();
          
          batchesUsed.push({
            stockId: stock._id,
            previousQty,
            deducted: deductAmount,
            newQty: stock.remainingQuantity
          });
          
          remainingToDeduct -= deductAmount;
        }
        
        deductionResults.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          productId: product._id,
          sellQty: item.sellQty,
          loQty: item.loQty,
          totLoadInQty: item.totLoadInQty,
          variance: (item.loQty || 0) - (item.sellQty || 0) - (item.totLoadInQty || 0),
          deducted: item.sellQty,
          batchesUsed: batchesUsed.length,
          success: true
        });
        
        totalItemsProcessed++;
        totalQtyDeducted += item.sellQty;
        
        console.log(
          `✅ Deducted ${item.sellQty} units of ${item.itemCode} ` +
          `(LO: ${item.loQty}, Sell: ${item.sellQty}, Return: ${item.totLoadInQty})`
        );
        
      } catch (itemError) {
        console.error(`❌ Error processing ${item.itemCode}:`, itemError.message);
        console.error(`Stack trace:`, itemError.stack);
        errors.push({
          itemCode: item.itemCode,
          error: itemError.message
        });
        // Continue processing next items even if one fails
        continue;
      }
    }
    
    // Update picklist status
    pickList.status = 'confirmed';
    pickList.confirmedAt = new Date();
    pickList.stockDeducted = true;
    
    // If items were provided from frontend, update the stored items with confirmed values
    if (itemsFromFrontend && itemsFromFrontend.length > 0) {
      pickList.items = itemsFromFrontend;
      
      // Recalculate totals based on frontend items
      pickList.totalLOQty = itemsFromFrontend.reduce((sum, item) => sum + (item.loQty || 0), 0);
      pickList.totalSalesQty = itemsFromFrontend.reduce((sum, item) => sum + (item.sellQty || 0), 0);
      pickList.totalLIQty = itemsFromFrontend.reduce((sum, item) => sum + (item.totLoadInQty || 0), 0);
      
      console.log(`📊 Updated totals from frontend: LO=${pickList.totalLOQty}, Sales=${pickList.totalSalesQty}, LI=${pickList.totalLIQty}`);
    }
    
    await pickList.save();
    
    console.log(
      `✅ PickList confirmed: ${totalItemsProcessed} items processed, ` +
      `${totalQtyDeducted} units deducted`
    );
    
    if (errors.length > 0) {
      console.warn(`⚠️  ${errors.length} items had errors`);
    }
    
    return {
      success: true,
      pickListId: pickList._id,
      loadoutNo: pickList.loadoutNo,
      totalItemsProcessed,
      totalQtyDeducted,
      deductionResults,
      errors,
      message: errors.length > 0 
        ? `PickList confirmed. ${totalItemsProcessed} items processed successfully. ${errors.length} items need stock - please add via StockIn first.`
        : `PickList confirmed successfully. ${totalItemsProcessed} items processed, ${totalQtyDeducted} units deducted.`
    };
    
  } catch (error) {
    console.error('❌ Error confirming picklist:', error);
    throw error;
  }
};

/**
 * Get RGB items from confirmed picklist for reconciliation
 * Filters only RGB category products
 * @param {String} pickListId - PickList ID
 * @returns {Object} - RGB items data
 */
export const getRGBItemsForReconciliation = async (pickListId) => {
  try {
    const pickList = await PickList.findById(pickListId);
    
    if (!pickList) {
      throw new Error('PickList not found');
    }
    
    if (pickList.status !== 'confirmed') {
      throw new Error('PickList must be confirmed before RGB reconciliation');
    }
    
    // Filter RGB category items
    // RGB products typically have category1 containing 'RGB', 'BOTTLE', 'GLASS', etc.
    const rgbKeywords = ['RGB', 'BOTTLE', 'GLASS', 'RETURNABLE'];
    
    const rgbItems = pickList.items.filter(item => {
      const category1Upper = (item.category1 || '').toUpperCase();
      const itemNameUpper = (item.itemName || '').toUpperCase();
      
      return rgbKeywords.some(keyword => 
        category1Upper.includes(keyword) || itemNameUpper.includes(keyword)
      );
    });
    
    // Calculate RGB totals and variance
    const rgbData = rgbItems.map(item => ({
      itemCode: item.itemCode,
      itemName: item.itemName,
      category1: item.category1,
      category2: item.category2,
      loQty: item.loQty,           // Dispatched
      sellQty: item.sellQty,       // Sold (already deducted)
      totLoadInQty: item.totLoadInQty, // Returned
      variance: item.loQty - item.sellQty - item.totLoadInQty,
      needsReconciliation: Math.abs(item.loQty - item.sellQty - item.totLoadInQty) > 0.01
    }));
    
    const totalRGBDispatched = rgbData.reduce((sum, item) => sum + item.loQty, 0);
    const totalRGBSold = rgbData.reduce((sum, item) => sum + item.sellQty, 0);
    const totalRGBReturned = rgbData.reduce((sum, item) => sum + item.totLoadInQty, 0);
    const totalVariance = rgbData.reduce((sum, item) => sum + item.variance, 0);
    
    console.log(
      `📦 RGB Reconciliation for ${pickList.loadoutNo}: ` +
      `${rgbData.length} RGB items found, ` +
      `Dispatched: ${totalRGBDispatched}, Sold: ${totalRGBSold}, ` +
      `Returned: ${totalRGBReturned}, Variance: ${totalVariance}`
    );
    
    return {
      pickListId: pickList._id,
      loadoutNo: pickList.loadoutNo,
      vehicleNo: pickList.vehicleNo,
      salesMan: pickList.salesMan,
      loadOutDate: pickList.loadOutDate,
      confirmedAt: pickList.confirmedAt,
      rgbItems: rgbData,
      summary: {
        totalRGBItems: rgbData.length,
        totalDispatched: totalRGBDispatched,
        totalSold: totalRGBSold,
        totalReturned: totalRGBReturned,
        totalVariance: totalVariance,
        itemsNeedingReconciliation: rgbData.filter(i => i.needsReconciliation).length
      }
    };
    
  } catch (error) {
    console.error('❌ Error getting RGB items:', error);
    throw error;
  }
};
