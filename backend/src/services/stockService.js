/**
 * Stock In Service
 * Business logic for warehouse stock intake management
 * Simplified: Direct Product quantity update without batch tracking
 */

import StockIn from '../models/StockIn.js';
import Product from '../models/Product.js';
import Driver from '../models/Driver.js';
import PickListExtracted from '../models/PickListExtracted.js';
import mongoose from 'mongoose';

/**
 * Create stock intake entry
 * Simplified: Directly updates Product.quantity instead of creating batch entries
 */
export const createStockIn = async (stockData) => {
  // Verify product exists
  const product = await Product.findById(stockData.productId);
  
  if (!product) {
    throw new Error('Product not found');
  }
  
  if (!product.active) {
    throw new Error('Cannot add stock for inactive product');
  }
  
  // Update product quantity directly
  const previousQuantity = product.quantity || 0;
  product.quantity = previousQuantity + stockData.quantity;
  
  // Update purchase rate if provided
  if (stockData.purchaseRate) {
    product.purchaseRate = stockData.purchaseRate;
  }
  
  product.updatedAt = new Date();
  await product.save();
  
  // Create a simple log record (optional - for history tracking)
  const stockIn = new StockIn({
    productId: stockData.productId,
    quantity: stockData.quantity,
    dateReceived: stockData.dateReceived || new Date(),
    purchaseRate: stockData.purchaseRate || product.purchaseRate || 0,
    batchNo: `AUTO-${Date.now()}`, // Auto-generated for record keeping
    expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year default
    remainingQuantity: stockData.quantity
  });
  
  await stockIn.save();
  await stockIn.populate('productId', 'name size brandFullName code quantity');
  
  return {
    success: true,
    message: `Added ${stockData.quantity} units. New total: ${product.quantity}`,
    previousQuantity,
    addedQuantity: stockData.quantity,
    newQuantity: product.quantity,
    product: {
      _id: product._id,
      name: product.brandFullName || product.name,
      code: product.code,
      quantity: product.quantity,
      purchaseRate: product.purchaseRate
    },
    stockRecord: stockIn
  };
};

/**
 * Get all stock intake records with filters
 */
export const getAllStockIn = async (filters = {}) => {
  const query = {};
  
  if (filters.productId) {
    query.productId = filters.productId;
  }
  
  if (filters.batchNo) {
    query.batchNo = { $regex: filters.batchNo, $options: 'i' };
  }
  
  if (filters.startDate && filters.endDate) {
    query.dateReceived = {
      $gte: new Date(filters.startDate),
      $lte: new Date(filters.endDate)
    };
  }
  
  const stockRecords = await StockIn.find(query)
    .populate('productId', 'name size pricePerUnit category brandFullName')
    .sort({ dateReceived: -1 });
  
  // Transform productId to product for frontend compatibility
  return stockRecords.map(record => {
    const obj = record.toObject();
    obj.product = obj.productId;
    return obj;
  });
};

/**
 * Get stock by ID
 */
export const getStockById = async (stockId) => {
  const stock = await StockIn.findById(stockId)
    .populate('productId', 'name size pricePerUnit brandFullName')
    .lean();
  
  if (!stock) {
    throw new Error('Stock record not found');
  }
  
  return stock;
};

/**
 * Get available stock summary by product
 */
export const getAvailableStockSummary = async () => {
  const summary = await StockIn.aggregate([
    {
      $match: { remainingQuantity: { $gt: 0 } }
    },
    {
      $group: {
        _id: '$productId',
        totalQuantity: { $sum: '$remainingQuantity' },
        totalValue: {
          $sum: { $multiply: ['$remainingQuantity', '$ratePerUnit'] }
        },
        batches: { $sum: 1 }
      }
    },
    {
      $lookup: {
        from: 'products',
        localField: '_id',
        foreignField: '_id',
        as: 'product'
      }
    },
    {
      $unwind: '$product'
    },
    {
      $project: {
        productId: '$_id',
        productName: {
          $cond: {
            if: { $ne: ['$product.brandFullName', null] },
            then: '$product.brandFullName',
            else: {
              $cond: {
                if: { $ne: ['$product.name', null] },
                then: '$product.name',
                else: 'Unknown Product'
              }
            }
          }
        },
        productSize: {
          $cond: {
            if: { $ne: ['$product.ml', null] },
            then: '$product.ml',
            else: {
              $cond: {
                if: { $ne: ['$product.size', null] },
                then: '$product.size',
                else: '-'
              }
            }
          }
        },
        productCategory: {
          $cond: {
            if: { $ne: ['$product.brand', null] },
            then: '$product.brand',
            else: {
              $cond: {
                if: { $ne: ['$product.type', null] },
                then: '$product.type',
                else: '-'
              }
            }
          }
        },
        availableQuantity: '$totalQuantity',
        totalQuantity: 1,
        totalValue: 1,
        batches: 1
      }
    },
    {
      $sort: { productName: 1 }
    }
  ]);
  
  return summary;
};

/**
 * Get available stock for a specific product
 */
export const getAvailableStockByProduct = async (productId) => {
  const stockRecords = await StockIn.find({
    productId,
    remainingQuantity: { $gt: 0 }
  })
  .populate('productId', 'name size pricePerUnit brandFullName')
  .sort({ dateReceived: 1 }); // FIFO
  
  const totalAvailable = stockRecords.reduce((sum, record) => sum + record.remainingQuantity, 0);
  
  return {
    totalAvailable,
    records: stockRecords
  };
};

/**
 * Update stock quantity (used when dispatching to drivers)
 */
export const updateStockQuantity = async (stockId, quantityToDeduct) => {
  const stock = await StockIn.findById(stockId);
  
  if (!stock) {
    throw new Error('Stock record not found');
  }
  
  if (stock.remainingQuantity < quantityToDeduct) {
    throw new Error(`Insufficient stock. Available: ${stock.remainingQuantity}, Requested: ${quantityToDeduct}`);
  }
  
  stock.remainingQuantity -= quantityToDeduct;
  stock.updatedAt = Date.now();
  await stock.save();
  
  return stock;
};

/**
 * Get low stock alerts (less than threshold)
 */
export const getLowStockAlerts = async (threshold = 10) => {
  const lowStockProducts = await StockIn.aggregate([
    {
      $group: {
        _id: '$productId',
        totalRemaining: { $sum: '$remainingQuantity' }
      }
    },
    {
      $match: { totalRemaining: { $lt: threshold, $gt: 0 } }
    },
    {
      $lookup: {
        from: 'products',
        localField: '_id',
        foreignField: '_id',
        as: 'product'
      }
    },
    {
      $unwind: '$product'
    },
    {
      $project: {
        productId: '$_id',
        productName: '$product.name',
        productSize: '$product.size',
        remainingQuantity: '$totalRemaining'
      }
    },
    {
      $sort: { remainingQuantity: 1 }
    }
  ]);
  
  return lowStockProducts;
};

/**
 * Get stock intake statistics
 */
export const getStockStats = async (startDate, endDate) => {
  const matchStage = {};
  
  if (startDate && endDate) {
    matchStage.dateReceived = {
      $gte: new Date(startDate),
      $lte: new Date(endDate)
    };
  }
  
  const stats = await StockIn.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalStockValue: { $sum: '$totalValue' },
        totalQuantityReceived: { $sum: '$quantity' },
        totalQuantityRemaining: { $sum: '$remainingQuantity' },
        totalBatches: { $sum: 1 }
      }
    }
  ]);
  
  return stats[0] || {
    totalStockValue: 0,
    totalQuantityReceived: 0,
    totalQuantityRemaining: 0,
    totalBatches: 0
  };
};

/**
 * Mark stock as damaged/returned
 */
export const returnDamagedStock = async (stockId, damageReason, damagedQuantity, userId) => {
  const stock = await StockIn.findById(stockId);
  
  if (!stock) {
    throw new Error('Stock record not found');
  }
  
  if (stock.isDamaged) {
    throw new Error('This stock is already marked as damaged');
  }
  
  if (damagedQuantity > stock.remainingQuantity) {
    throw new Error(`Cannot return ${damagedQuantity} units. Only ${stock.remainingQuantity} units available`);
  }
  
  stock.isDamaged = true;
  stock.damageReason = damageReason;
  stock.damagedQuantity = damagedQuantity;
  stock.returnedAt = new Date();
  stock.returnedBy = userId;
  stock.remainingQuantity -= damagedQuantity; // Reduce available stock
  stock.updatedAt = Date.now();
  
  await stock.save();
  await stock.populate('productId', 'name size pricePerUnit brandFullName');
  await stock.populate('returnedBy', 'name phone');
  
  return stock;
};

/**
 * Get all damaged/returned stock
 */
export const getDamagedStock = async () => {
  const damagedStock = await StockIn.find({ isDamaged: true })
    .populate('productId', 'name size pricePerUnit category brandFullName')
    .populate('returnedBy', 'name phone role')
    .sort({ returnedAt: -1 });
  
  return damagedStock.map(record => {
    const obj = record.toObject();
    obj.product = obj.productId;
    return obj;
  });
};

/**
 * PICK LIST STOCK OPERATIONS
 */

/**
 * Reduce stock when pick list is loaded
 * Uses FIFO (First In First Out) method
 * @param {String} pickListId - Pick list ID
 * @returns {Object} - Result with success status and details
 */
export const reduceStockForPickList = async (pickListId) => {
  try {
    const pickList = await PickListExtracted.findById(pickListId);
    
    if (!pickList) {
      throw new Error('Pick list not found');
    }
    
    if (pickList.stockReduced) {
      return {
        success: true,
        message: 'Stock already reduced for this pick list',
        alreadyReduced: true
      };
    }
    
    const reductionLog = [];
    const insufficientStockItems = [];
    
    // Process each item in pick list
    for (const item of pickList.items) {
      try {
        // Extract actual product code from itemCode (remove prefix like "1.00.")
        // itemCode format: "1.00.DKO300" -> we need "DKO300"
        const actualCode = item.itemName || item.itemCode.split('.').pop();
        
        // Find product by item code
        // Some products have codes like "SPR200/SPR200P", so we search for codes that contain the actualCode
        const product = await Product.findOne({ 
          $or: [
            { code: actualCode },
            { code: { $regex: `^${actualCode}/`, $options: 'i' } },  // Match "SPR200/SPR200P" when searching for "SPR200"
            { code: { $regex: `/${actualCode}$`, $options: 'i' } }   // Match "SPR200P/SPR200" when searching for "SPR200"
          ]
        });
        
        if (!product) {
          console.warn(`⚠️ Product not found: ${actualCode} (from ${item.itemCode}) - ${item.itemName}`);
          insufficientStockItems.push({
            itemCode: item.itemCode,
            itemName: item.itemName,
            reason: 'Product not found in database'
          });
          continue;
        }
        
        // Find stock batches using FIFO (oldest first)
        const stockBatches = await StockIn.find({
          productId: product._id,
          remainingQuantity: { $gt: 0 }
        }).sort({ dateReceived: 1 }); // FIFO - oldest first
        
        // Calculate available stock
        const availableStock = stockBatches.reduce((sum, batch) => sum + batch.remainingQuantity, 0);
        
        if (availableStock < item.loQty) {
          insufficientStockItems.push({
            itemCode: item.itemCode,
            itemName: item.itemName,
            required: item.loQty,
            available: availableStock,
            shortage: item.loQty - availableStock
          });
          console.warn(`⚠️ Insufficient stock for ${item.itemName}: Need ${item.loQty}, Available ${availableStock}`);
          continue;
        }
        
        // Deduct from batches using FIFO
        let qtyToDeduct = item.loQty;
        const batchesUsed = [];
        
        for (const batch of stockBatches) {
          if (qtyToDeduct <= 0) break;
          
          const deductFromBatch = Math.min(qtyToDeduct, batch.remainingQuantity);
          
          batch.remainingQuantity -= deductFromBatch;
          await batch.save();
          
          batchesUsed.push({
            batchId: batch._id,
            batchNumber: batch.batchNumber,
            deducted: deductFromBatch,
            remaining: batch.remainingQuantity
          });
          
          qtyToDeduct -= deductFromBatch;
        }
        
        reductionLog.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          qtyDeducted: item.loQty,
          batchesUsed: batchesUsed.length,
          success: true
        });
        
        console.log(`✅ Stock reduced for ${item.itemName}: ${item.loQty} units from ${batchesUsed.length} batch(es)`);
        
      } catch (itemError) {
        console.error(`❌ Error processing item ${item.itemCode}:`, itemError.message);
        insufficientStockItems.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          reason: itemError.message
        });
      }
    }
    
    // Update pick list status
    if (insufficientStockItems.length === 0) {
      pickList.stockReduced = true;
      pickList.stockReducedAt = new Date();
      pickList.stockReductionError = null;
      await pickList.save();
      
      return {
        success: true,
        message: 'Stock reduced successfully for all items',
        pickListNumber: pickList.pickListNumber,
        itemsProcessed: reductionLog.length,
        reductionLog
      };
    } else {
      // Partial success
      const errorMessage = `Stock reduction incomplete. ${insufficientStockItems.length} item(s) have insufficient stock.`;
      pickList.stockReductionError = errorMessage;
      await pickList.save();
      
      return {
        success: false,
        message: errorMessage,
        pickListNumber: pickList.pickListNumber,
        itemsProcessed: reductionLog.length,
        itemsFailed: insufficientStockItems.length,
        reductionLog,
        insufficientStockItems
      };
    }
    
  } catch (error) {
    console.error('❌ Stock reduction failed:', error);
    throw error;
  }
};

/**
 * Reduce stock based on SELL QTY (not Load Out Qty)
 * This is used after admin approval - deducts actual sales quantity
 * 
 * IMPORTANT: Uses TWO-PHASE approach to prevent partial stock reduction
 * Phase 1: Validate ALL items have sufficient stock
 * Phase 2: Only if ALL pass, proceed with actual reduction
 * 
 * @param {String} pickListId - Pick list ID
 * @returns {Object} - Result with success status and details
 */
export const reduceStockBySellQty = async (pickListId) => {
  try {
    const pickList = await PickListExtracted.findById(pickListId);
    
    if (!pickList) {
      throw new Error('Pick list not found');
    }
    
    if (pickList.stockReduced) {
      return {
        success: true,
        message: 'Stock already reduced for this pick list',
        alreadyReduced: true
      };
    }
    
    // ============ PHASE 1: PRE-VALIDATION ============
    // Check ALL items have sufficient stock BEFORE making any changes
    console.log(`\n📋 [Phase 1] Pre-validating stock for picklist: ${pickList.pickListNumber}`);
    
    const validationResults = [];
    const insufficientStockItems = [];
    
    for (const item of pickList.items) {
      // Skip items with no sellQty
      if (!item.sellQty || item.sellQty <= 0) {
        validationResults.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          required: 0,
          available: 0,
          status: 'skipped',
          reason: 'No sales quantity'
        });
        continue;
      }
      
      // Extract actual product code
      const actualCode = item.itemName || item.itemCode.split('.').pop();
      
      console.log(`🔍 Checking item: ${actualCode} (sellQty: ${item.sellQty})`);
      
      // Find product by item code
      const product = await Product.findOne({ 
        $or: [
          { code: actualCode },
          { code: { $regex: `^${actualCode}/`, $options: 'i' } },
          { code: { $regex: `/${actualCode}$`, $options: 'i' } }
        ]
      });
      
      if (!product) {
        console.log(`❌ Product not found: ${actualCode}`);
        insufficientStockItems.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          required: item.sellQty,
          available: 0,
          shortage: item.sellQty,
          reason: 'Product not found in database'
        });
        continue;
      }
      
      console.log(`✅ Product found: ${product.code}, quantity: ${product.quantity}`);
      
      // Simplified: Check Product.quantity directly
      const availableStock = product.quantity || 0;
      const roundedAvailable = Math.round(availableStock * 100) / 100;
      const roundedRequired = Math.round(item.sellQty * 100) / 100;
      
      if (roundedAvailable < roundedRequired) {
        insufficientStockItems.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          required: roundedRequired,
          available: roundedAvailable,
          shortage: Math.round((roundedRequired - roundedAvailable) * 100) / 100,
          reason: 'Insufficient stock'
        });
      } else {
        validationResults.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          productId: product._id,
          required: roundedRequired,
          available: roundedAvailable,
          status: 'valid'
        });
      }
    }
    
    // ============ FAIL FAST: If ANY item has insufficient stock, STOP ============
    if (insufficientStockItems.length > 0) {
      console.log(`\n❌ [Phase 1 FAILED] ${insufficientStockItems.length} item(s) have insufficient stock:`);
      insufficientStockItems.forEach(item => {
        console.log(`   - ${item.itemName}: Need ${item.required}, Available ${item.available} (Shortage: ${item.shortage})`);
      });
      
      // DO NOT throw error - return structured response for controller to handle
      return {
        success: false,
        message: `Cannot approve: ${insufficientStockItems.length} item(s) have insufficient stock`,
        pickListNumber: pickList.pickListNumber,
        phase: 'validation',
        itemsValidated: validationResults.length,
        itemsFailed: insufficientStockItems.length,
        insufficientStockItems,
        // Provide actionable info
        suggestion: 'Please add stock for the following items before approving this picklist'
      };
    }
    
    console.log(`\n✅ [Phase 1 PASSED] All ${validationResults.length} items have sufficient stock`);
    
    // ============ PHASE 2: ACTUAL STOCK REDUCTION ============
    console.log(`\n📦 [Phase 2] Reducing stock for validated items...`);
    
    const reductionLog = [];
    
    for (const item of pickList.items) {
      // Skip items with no sellQty
      if (!item.sellQty || item.sellQty <= 0) {
        reductionLog.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          qtyDeducted: 0,
          reason: 'No sales quantity',
          success: true
        });
        continue;
      }
      
      const actualCode = item.itemName || item.itemCode.split('.').pop();
      
      const product = await Product.findOne({ 
        $or: [
          { code: actualCode },
          { code: { $regex: `^${actualCode}/`, $options: 'i' } },
          { code: { $regex: `/${actualCode}$`, $options: 'i' } }
        ]
      });
      
      if (!product) {
        continue; // Should not happen due to Phase 1 validation
      }

      // Simplified: Reduce Product.quantity directly
      const previousQty = product.quantity || 0;
      const qtyToDeduct = Math.round(item.sellQty * 100) / 100;
      product.quantity = Math.round((previousQty - qtyToDeduct) * 100) / 100;
      product.updatedAt = new Date();
      await product.save();
      
      reductionLog.push({
        itemCode: item.itemCode,
        itemName: item.itemName,
        qtyDeducted: qtyToDeduct,
        previousQty,
        newQty: product.quantity,
        success: true
      });
      
      console.log(`✅ Stock reduced for ${item.itemName}: ${qtyToDeduct} units. New quantity: ${product.quantity}`);
    }
    
    // Mark picklist as stock reduced
    pickList.stockReduced = true;
    pickList.stockReducedAt = new Date();
    pickList.stockReductionError = null;
    await pickList.save();
    
    console.log(`\n✅ [Phase 2 COMPLETE] Stock reduced successfully for picklist: ${pickList.pickListNumber}`);
    
    return {
      success: true,
      message: 'Stock reduced successfully based on sell quantities',
      pickListNumber: pickList.pickListNumber,
      itemsProcessed: reductionLog.length,
      reductionLog
    };
    
  } catch (error) {
    console.error('❌ Stock reduction (by sell qty) failed:', error);
    throw error;
  }
};

/**
 * Reduce stock for an array of items directly (for counter sales, manual products, etc.)
 * Does NOT require a picklist - works with direct item data
 * 
 * @param {Array} items - Array of items with { itemCode, itemName, sellQty, mrp }
 * @returns {Object} - Result with success status and details
 */
export const reduceStockForItems = async (items) => {
  try {
    if (!items || items.length === 0) {
      return {
        success: true,
        message: 'No items to process',
        itemsProcessed: 0
      };
    }

    console.log(`\n📋 [Phase 1] Pre-validating stock for ${items.length} items...`);

    const validationResults = [];
    const insufficientStockItems = [];

    // Phase 1: Validate ALL items
    for (const item of items) {
      if (!item.sellQty || item.sellQty <= 0) {
        continue;
      }

      const actualCode = item.itemCode || item.itemName;

      const product = await Product.findOne({
        $or: [
          { code: actualCode },
          { code: { $regex: `^${actualCode}/`, $options: 'i' } },
          { code: { $regex: `/${actualCode}$`, $options: 'i' } }
        ]
      });

      if (!product) {
        insufficientStockItems.push({
          itemCode: actualCode,
          itemName: item.itemName,
          required: item.sellQty,
          available: 0,
          shortage: item.sellQty,
          reason: 'Product not found in inventory'
        });
        continue;
      }

      // Simplified: Check Product.quantity directly instead of StockBatch
      const availableQty = product.quantity || 0;

      if (availableQty < item.sellQty) {
        insufficientStockItems.push({
          itemCode: actualCode,
          itemName: item.itemName,
          required: item.sellQty,
          available: availableQty,
          shortage: item.sellQty - availableQty
        });
      }

      validationResults.push({
        itemCode: actualCode,
        itemName: item.itemName,
        required: item.sellQty,
        available: availableQty,
        status: availableQty >= item.sellQty ? 'sufficient' : 'insufficient'
      });
    }

    if (insufficientStockItems.length > 0) {
      return {
        success: false,
        message: 'Insufficient stock for some items',
        insufficientItems: insufficientStockItems,
        suggestion: 'Please add stock before finalizing'
      };
    }

    console.log(`✅ [Phase 1 PASSED] All items have sufficient stock`);

    // Phase 2: Actual stock reduction
    console.log(`\n📦 [Phase 2] Reducing stock for validated items...`);

    const reductionLog = [];

    for (const item of items) {
      if (!item.sellQty || item.sellQty <= 0) {
        continue;
      }

      const actualCode = item.itemCode || item.itemName;

      const product = await Product.findOne({
        $or: [
          { code: actualCode },
          { code: { $regex: `^${actualCode}/`, $options: 'i' } },
          { code: { $regex: `/${actualCode}$`, $options: 'i' } }
        ]
      });

      if (!product) {
        continue; // Should not happen due to Phase 1 validation
      }

      // Simplified: Reduce Product.quantity directly
      const previousQty = product.quantity || 0;
      product.quantity = previousQty - item.sellQty;
      product.updatedAt = new Date();
      await product.save();

      console.log(`✅ Stock reduced for ${actualCode}: ${item.sellQty} units. New quantity: ${product.quantity}`);

      reductionLog.push({
        itemCode: actualCode,
        itemName: item.itemName,
        qtyDeducted: item.sellQty,
        previousQty,
        newQty: product.quantity,
        success: true
      });
    }

    console.log(`\n✅ [Phase 2 COMPLETE] Stock reduced successfully for ${reductionLog.length} items`);

    return {
      success: true,
      message: 'Stock reduced successfully',
      itemsProcessed: reductionLog.length,
      reductionLog
    };

  } catch (error) {
    console.error('❌ Stock reduction for items failed:', error);
    throw error;
  }
};

/**
 * Add back stock when items are returned
 * @param {String} pickListId - Pick list ID
 * @param {Number} returnedFullCrates - Number of full crates returned
 * @returns {Object} - Result with success status
 */
export const addBackReturnedStock = async (pickListId, returnedFullCrates) => {
  try {
    const pickList = await PickListExtracted.findById(pickListId);
    
    if (!pickList) {
      throw new Error('Pick list not found');
    }
    
    if (returnedFullCrates <= 0) {
      return {
        success: true,
        message: 'No items to add back',
        itemsAdded: 0
      };
    }
    
    const addBackLog = [];
    
    // Calculate proportional return for each item
    for (const item of pickList.items) {
      try {
        const product = await Product.findOne({ code: item.itemCode });
        
        if (!product) {
          console.warn(`⚠️ Product not found: ${item.itemCode}`);
          continue;
        }
        
        // Calculate proportional quantity to add back
        const itemReturnedQty = Math.floor((item.loQty / pickList.totalLoQty) * returnedFullCrates);
        
        if (itemReturnedQty <= 0) continue;
        
        // Find latest batch (LIFO for returns)
        const latestBatch = await StockIn.findOne({
          productId: product._id
        }).sort({ dateReceived: -1 });
        
        if (latestBatch) {
          latestBatch.remainingQuantity += itemReturnedQty;
          await latestBatch.save();
          
          // Update item return tracking
          item.returnedFullQty = itemReturnedQty;
          
          addBackLog.push({
            itemCode: item.itemCode,
            itemName: item.itemName,
            qtyAdded: itemReturnedQty,
            batchNumber: latestBatch.batchNumber
          });
          
          console.log(`✅ Added back ${itemReturnedQty} units of ${item.itemName} to batch ${latestBatch.batchNumber}`);
        }
        
      } catch (itemError) {
        console.error(`❌ Error adding back item ${item.itemCode}:`, itemError.message);
      }
    }
    
    // Update pick list
    pickList.returnedFullCrates = returnedFullCrates;
    pickList.returnStatus = 'partial';
    await pickList.save();
    
    return {
      success: true,
      message: `Added back ${returnedFullCrates} crates to stock`,
      itemsAdded: addBackLog.length,
      addBackLog
    };
    
  } catch (error) {
    console.error('❌ Add back stock failed:', error);
    throw error;
  }
};

/**
 * Reverse stock reduction (undo)
 * @param {String} pickListId - Pick list ID
 * @returns {Object} - Result with success status
 */
export const reverseStockReduction = async (pickListId) => {
  try {
    const pickList = await PickListExtracted.findById(pickListId);
    
    if (!pickList) {
      throw new Error('Pick list not found');
    }
    
    if (!pickList.stockReduced) {
      return {
        success: true,
        message: 'Stock was not reduced, nothing to reverse'
      };
    }
    
    // Add back all items using addBackReturnedStock with total quantity
    const result = await addBackReturnedStock(pickListId, pickList.totalLoQty);
    
    // Update pick list status
    pickList.stockReduced = false;
    pickList.stockReducedAt = null;
    pickList.stockReductionError = null;
    await pickList.save();
    
    return {
      success: true,
      message: 'Stock reduction reversed successfully',
      ...result
    };
    
  } catch (error) {
    console.error('❌ Reverse stock reduction failed:', error);
    throw error;
  }
};
