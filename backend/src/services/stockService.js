/**
 * Stock Service - Simplified
 * Business logic for stock management
 * Uses Product.quantity as SINGLE SOURCE OF TRUTH
 * 
 * IMPORTANT: Stock is stored in boxes.pieces format (e.g., 994.18 = 994 boxes + 18 pieces)
 * Must convert to total pieces, do arithmetic, then convert back to boxes.pieces
 */

import Product from '../models/Product.js';
import PickListExtracted from '../models/PickListExtracted.js';
import mongoose from 'mongoose';

/**
 * Find product by code with MRP-based disambiguation.
 * When multiple products share a code prefix (e.g., KNW115 vs KNW115NF),
 * uses item.mrp to pick the correct product.
 * 
 * @param {string} code - The product code to match
 * @param {number|string|null} itemMrp - MRP from picklist item (for disambiguation)
 * @param {Object|null} session - Optional MongoDB session
 * @returns {Object|null} - Matched product or null
 */
const findProductByCodeWithMrp = async (code, itemMrp = null, session = null) => {
  // Step 1: Check if there are multiple products with exact same code
  const productCount = await Product.countDocuments({ code: code });
  
  if (productCount > 1 && itemMrp != null && itemMrp !== 0) {
    // Multiple products with same code - use MRP to disambiguate
    console.log(`🔍 Stock: Multiple products (${productCount}) found for code "${code}" - using MRP`);
    
    const mrpNum = parseFloat(String(itemMrp).replace(/[^\d.]/g, ''));
    if (mrpNum > 0) {
      let allProductsQuery = Product.find({ code: code });
      if (session) allProductsQuery = allProductsQuery.session(session);
      const allProducts = await allProductsQuery;
      
      const mrpMatch = allProducts.find(p => {
        const productMrpString = String(p.mrp || '').replace(/[^\d.]/g, '');
        const productMrp = parseFloat(productMrpString) || 0;
        return Math.abs(productMrp - mrpNum) < 0.01;
      });
      
      if (mrpMatch) {
        console.log(`✅ Stock matched by CODE + MRP: ${code} + ₹${mrpNum} → ${mrpMatch.brand}`);
        return mrpMatch;
      } else {
        console.warn(`⚠️ Stock: No product for code "${code}" with MRP ₹${mrpNum}, using first match`);
        return allProducts[0];
      }
    }
  }
  
  // Step 2: Try exact code match
  let query = Product.findOne({ code: code });
  if (session) query = query.session(session);
  const exactMatch = await query;

  // If no MRP provided or single match found, return it
  if (itemMrp == null || itemMrp === 0 || productCount <= 1) {
    if (exactMatch) return exactMatch;
    // Fallback: try regex patterns for codes with slashes (e.g., "ABC/XYZ")
    let fallbackQuery = Product.findOne({
      $or: [
        { code: { $regex: `^${code}/`, $options: 'i' } },
        { code: { $regex: `/${code}$`, $options: 'i' } }
      ]
    });
    if (session) fallbackQuery = fallbackQuery.session(session);
    return await fallbackQuery;
  }

  // Step 3: Verify exact match's MRP
  const mrpNum = parseFloat(itemMrp);
  if (exactMatch) {
    const productMrp = parseFloat(exactMatch.mrp) || 0;
    if (Math.abs(productMrp - mrpNum) < 0.01) {
      return exactMatch; // Perfect match: code + MRP both match
    }
    console.log(`⚠️ MRP mismatch for code "${code}": Product MRP=₹${productMrp}, Picklist MRP=₹${mrpNum}`);
  }

  // Step 4: Find products with similar codes, then filter by MRP
  let altQuery = Product.find({
    $or: [
      { code: code },
      { code: { $regex: `^${code}`, $options: 'i' } },
      { code: { $regex: `^${code}/`, $options: 'i' } },
      { code: { $regex: `/${code}$`, $options: 'i' } }
    ]
  });
  if (session) altQuery = altQuery.session(session);
  const candidates = await altQuery;

  if (candidates.length <= 1) {
    return exactMatch || (candidates.length === 1 ? candidates[0] : null);
  }

  // Multiple candidates found — use MRP to disambiguate
  const mrpMatch = candidates.find(p => Math.abs(parseFloat(p.mrp) - mrpNum) < 0.01);
  if (mrpMatch) {
    console.log(`✅ MRP disambiguation: Code "${code}" + MRP ₹${mrpNum} → "${mrpMatch.code}" (${mrpMatch.brandFullName})`);
    return mrpMatch;
  }

  console.log(`⚠️ No MRP match found among ${candidates.length} candidates for code "${code}" MRP ₹${mrpNum}`);
  return exactMatch || candidates[0];
};

/**
 * Convert boxes.pieces format to TOTAL PIECES
 * Example: 5.06 with packSize 24 = 5 boxes + 6 pieces = (5 × 24) + 6 = 126 pieces
 */
export const boxesPiecesToTotalPieces = (boxesPiecesValue, packSize) => {
  // CRITICAL: Ensure input is a number
  const value = parseFloat(boxesPiecesValue) || 0;
  if (value === 0) return 0;
  if (!packSize || packSize <= 0) packSize = 1;

  // Preserve sign so negative bill-cancel deltas reduce stock correctly.
  const sign = value < 0 ? -1 : 1;
  const absValue = Math.abs(value);
  
  const boxes = Math.floor(absValue);
  const pieces = Math.round((absValue - boxes) * 100); // .06 → 6, .18 → 18
  
  return sign * ((boxes * packSize) + pieces);
};

/**
 * Convert TOTAL PIECES back to boxes.pieces format
 * Example: 23874 pieces with packSize 24 = 994 boxes + 18 pieces = 994.18
 */
export const totalPiecesToBoxesPieces = (totalPieces, packSize) => {
  if (!totalPieces || totalPieces < 0) return 0;
  if (!packSize || packSize <= 0) packSize = 1;
  
  const boxes = Math.floor(totalPieces / packSize);
  const pieces = totalPieces % packSize;
  
  // Format as boxes.pieces (e.g., 994 boxes + 18 pieces = 994.18)
  return boxes + (pieces / 100);
};

/**
 * Subtract sellQty from stock using proper boxes.pieces arithmetic
 * @param {number} stockBoxesPieces - Current stock in boxes.pieces format
 * @param {number} deductBoxesPieces - Amount to deduct in boxes.pieces format
 * @param {number} packSize - Pack size (pieces per box)
 * @returns {number} New stock in boxes.pieces format
 */
export const subtractBoxesPieces = (stockBoxesPieces, deductBoxesPieces, packSize) => {
  // CRITICAL: Ensure inputs are numbers
  const stock = parseFloat(stockBoxesPieces) || 0;
  const deduct = parseFloat(deductBoxesPieces) || 0;
  const pack = parseInt(packSize) || 1;
  
  const stockPieces = boxesPiecesToTotalPieces(stock, pack);
  const deductPieces = boxesPiecesToTotalPieces(deduct, pack);
  const resultPieces = stockPieces - deductPieces;
  
  console.log(`📦 Stock: ${stock} (${stockPieces} pcs) - Deduct: ${deduct} (${deductPieces} pcs) = ${resultPieces} pcs = ${totalPiecesToBoxesPieces(Math.max(0, resultPieces), pack)} boxes.pcs`);
  
  return totalPiecesToBoxesPieces(Math.max(0, resultPieces), pack);
};

/**
 * Add quantity to stock using proper boxes.pieces arithmetic
 * @param {number} stockBoxesPieces - Current stock in boxes.pieces format
 * @param {number} addBoxesPieces - Amount to add in boxes.pieces format
 * @param {number} packSize - Pack size (pieces per box)
 * @returns {number} New stock in boxes.pieces format
 */
export const addBoxesPieces = (stockBoxesPieces, addBoxesPiecesVal, packSize) => {
  const stockPieces = boxesPiecesToTotalPieces(stockBoxesPieces, packSize);
  const addPieces = boxesPiecesToTotalPieces(addBoxesPiecesVal, packSize);
  const resultPieces = stockPieces + addPieces;
  
  console.log(`📦 Stock: ${stockBoxesPieces} (${stockPieces} pcs) + Add: ${addBoxesPiecesVal} (${addPieces} pcs) = ${resultPieces} pcs = ${totalPiecesToBoxesPieces(resultPieces, packSize)} boxes.pcs`);
  
  return totalPiecesToBoxesPieces(resultPieces, packSize);
};

/**
 * Extract numeric packSize from string (e.g., "24" or "Pack of 24" → 24)
 */
export const extractPackSize = (packSizeStr) => {
  if (!packSizeStr) return 1;
  if (typeof packSizeStr === 'number') return packSizeStr;
  const match = String(packSizeStr).match(/\d+/);
  return match ? parseInt(match[0]) : 1;
};

/**
 * @deprecated Use subtractBoxesPieces instead
 */
export const convertBoxesPiecesToDecimal = (boxesPiecesValue, packSize = 1) => {
  return boxesPiecesValue || 0;
};

/**
 * Add stock to product (Purchase/Stock In)
 * Updates Product.quantity directly - SINGLE SOURCE OF TRUTH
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
  
  // Update product quantity directly (SINGLE SOURCE OF TRUTH)
  const previousQuantity = product.quantity || 0;
  product.quantity = previousQuantity + stockData.quantity;
  
  // Update purchase rate if provided
  if (stockData.purchaseRate) {
    product.purchaseRate = stockData.purchaseRate;
  }
  
  product.updatedAt = new Date();
  await product.save();
  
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
    }
  };
};

/**
 * Get all products with stock information
 */
export const getAllStockIn = async (filters = {}) => {
  const query = { active: true };
  
  if (filters.productId) {
    query._id = filters.productId;
  }
  
  const products = await Product.find(query)
    .select('name code brandFullName quantity purchaseRate mrp type updatedAt')
    .sort({ updatedAt: -1 })
    .lean();  // OPTIMIZATION: Use lean() for read-only queries
  
  return products.map(product => ({
    _id: product._id,
    product: {
      _id: product._id,
      name: product.brandFullName || product.name,
      code: product.code
    },
    productId: product._id,
    productName: product.brandFullName || product.name,
    productCode: product.code,
    quantity: product.quantity,
    remainingQuantity: product.quantity, // Alias for compatibility
    purchaseRate: product.purchaseRate,
    mrp: product.mrp,
    type: product.type,
    dateReceived: product.updatedAt
  }));
};

/**
 * Get product stock by ID
 */
export const getStockInById = async (productId) => {
  const product = await Product.findById(productId)
    .select('name code brandFullName quantity purchaseRate mrp type updatedAt');
  
  if (!product) {
    throw new Error('Product not found');
  }
  
  return {
    _id: product._id,
    productId: product._id,
    product: {
      _id: product._id,
      name: product.brandFullName || product.name,
      code: product.code
    },
    quantity: product.quantity,
    remainingQuantity: product.quantity,
    purchaseRate: product.purchaseRate,
    mrp: product.mrp,
    dateReceived: product.updatedAt
  };
};

/**
 * Get stock by ID (alias for compatibility)
 */
export const getStockById = async (productId) => {
  return getStockInById(productId);
};

/**
 * Get available stock summary by product
 */
export const getAvailableStockSummary = async () => {
  const products = await Product.find({ active: true })
    .select('name code brandFullName quantity purchaseRate mrp')
    .lean();  // OPTIMIZATION: Use lean() for read-only queries
  
  return products.map(product => ({
    productId: product._id,
    productName: product.brandFullName || product.name,
    productCode: product.code,
    totalQuantity: product.quantity,
    totalValue: (product.quantity || 0) * (product.purchaseRate || 0),
    mrp: product.mrp
  }));
};

/**
 * Get available stock by product
 */
export const getAvailableStockByProduct = async (productId) => {
  const product = await Product.findById(productId)
    .select('name code brandFullName quantity purchaseRate mrp');
  
  if (!product) {
    throw new Error('Product not found');
  }
  
  return {
    productId: product._id,
    productName: product.brandFullName || product.name,
    productCode: product.code,
    availableQuantity: product.quantity,
    purchaseRate: product.purchaseRate,
    totalValue: (product.quantity || 0) * (product.purchaseRate || 0),
    mrp: product.mrp
  };
};

/**
 * Update stock quantity
 */
export const updateStock = async (productId, quantityChange) => {
  const product = await Product.findById(productId);
  
  if (!product) {
    throw new Error('Product not found');
  }
  
  product.quantity = (product.quantity || 0) + quantityChange;
  product.updatedAt = new Date();
  await product.save();
  
  return product;
};

/**
 * Get low stock alerts (less than threshold)
 */
export const getLowStockAlerts = async (threshold = 10) => {
  const lowStockProducts = await Product.find({
    active: true,
    quantity: { $lt: threshold, $gt: 0 }
  })
  .select('name code brandFullName quantity mrp')
  .sort({ quantity: 1 })
  .lean();  // OPTIMIZATION: Use lean() for read-only queries
  
  return lowStockProducts.map(product => ({
    productId: product._id,
    productName: product.brandFullName || product.name,
    productCode: product.code,
    remainingQuantity: product.quantity,
    mrp: product.mrp
  }));
};

/**
 * Get stock statistics
 */
export const getStockStats = async () => {
  const stats = await Product.aggregate([
    { $match: { active: true } },
    {
      $group: {
        _id: null,
        totalProducts: { $sum: 1 },
        totalQuantity: { $sum: '$quantity' },
        totalStockValue: { 
          $sum: { 
            $multiply: ['$quantity', { $toDouble: { $ifNull: ['$purchaseRate', 0] } }] 
          } 
        },
        lowStockProducts: {
          $sum: { $cond: [{ $lt: ['$quantity', 10] }, 1, 0] }
        },
        outOfStockProducts: {
          $sum: { $cond: [{ $eq: ['$quantity', 0] }, 1, 0] }
        }
      }
    }
  ]);
  
  return stats[0] || {
    totalProducts: 0,
    totalQuantity: 0,
    totalStockValue: 0,
    lowStockProducts: 0,
    outOfStockProducts: 0
  };
};

/**
 * Reduce stock for damaged items (deduct from Product.quantity)
 */
export const returnDamagedStock = async (productId, damageReason, damagedQuantity) => {
  const product = await Product.findById(productId);
  
  if (!product) {
    throw new Error('Product not found');
  }
  
  if (damagedQuantity > product.quantity) {
    throw new Error(`Cannot remove ${damagedQuantity} units. Only ${product.quantity} units available`);
  }
  
  // Reduce quantity for damaged stock
  product.quantity -= damagedQuantity;
  product.updatedAt = new Date();
  await product.save();
  
  return {
    success: true,
    message: `Removed ${damagedQuantity} damaged units`,
    product: {
      _id: product._id,
      name: product.brandFullName || product.name,
      code: product.code,
      quantity: product.quantity
    },
    damagedQuantity,
    reason: damageReason
  };
};

/**
 * Get products with low or zero stock (considered as issues)
 */
export const getDamagedStock = async () => {
  const products = await Product.find({
    active: true,
    quantity: { $lt: 5 } // Products with critically low stock
  })
  .select('name code brandFullName quantity mrp')
  .sort({ quantity: 1 })
  .lean();  // OPTIMIZATION: Use lean() for read-only queries
  
  return products.map(product => ({
    productId: product._id,
    product: {
      _id: product._id,
      name: product.brandFullName || product.name,
      code: product.code
    },
    productName: product.brandFullName || product.name,
    productCode: product.code,
    remainingQuantity: product.quantity,
    quantity: product.quantity,
    status: product.quantity === 0 ? 'Out of Stock' : 'Critically Low'
  }));
};

/**
 * Reduce stock for picklist assignment
 * Uses SINGLE SOURCE OF TRUTH: Product.quantity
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
        const actualCode = item.itemName || item.itemCode.split('.').pop();
        
        // Find product by item code (with MRP disambiguation)
        const product = await findProductByCodeWithMrp(actualCode, item.mrp);
        
        if (!product) {
          console.warn(`⚠️ Product not found: ${actualCode}`);
          insufficientStockItems.push({
            itemCode: item.itemCode,
            itemName: item.itemName,
            reason: 'Product not found in database'
          });
          continue;
        }
        
        // Get available stock from Product.quantity (SINGLE SOURCE OF TRUTH)
        const availableStock = product.quantity || 0;
        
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
        
        // Deduct from Product.quantity (SINGLE SOURCE OF TRUTH)
        const previousQty = product.quantity;
        product.quantity = previousQty - item.loQty;
        product.updatedAt = new Date();
        await product.save();
        
        reductionLog.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          qtyDeducted: item.loQty,
          previousQty,
          newQty: product.quantity,
          success: true
        });
        
        console.log(`✅ Stock reduced for ${item.itemName}: ${item.loQty} units. New quantity: ${product.quantity}`);
        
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
      return {
        success: false,
        message: `Cannot reduce stock: ${insufficientStockItems.length} item(s) have insufficient stock`,
        pickListNumber: pickList.pickListNumber,
        itemsProcessed: reductionLog.length,
        itemsFailed: insufficientStockItems.length,
        insufficientStockItems,
        reductionLog
      };
    }
    
  } catch (error) {
    console.error('❌ Stock reduction failed:', error);
    throw error;
  }
};

/**
 * VALIDATE stock availability for picklist (NO DEDUCTION)
 * Used during approval to ensure stock is available
 * Actual deduction happens on driver load finalization
 * IMPORTANT: sellQty is in boxes.pieces format - must convert using packSize
 */
export const validateStockForPickList = async (pickListId) => {
  try {
    const pickList = await PickListExtracted.findById(pickListId);
    
    if (!pickList) {
      throw new Error('Pick list not found');
    }
    
    console.log(`\n📋 [VALIDATION ONLY] Checking stock for picklist: ${pickList.pickListNumber} (boxes.pieces format)`);
    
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
      
      // Find product by item code (with MRP disambiguation)
      const product = await findProductByCodeWithMrp(actualCode, item.mrp);
      
      if (!product) {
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
      
      // Get packSize and convert boxes.pieces to decimal boxes
      const packSize = extractPackSize(product.packSize);
      const decimalQtyRequired = convertBoxesPiecesToDecimal(item.sellQty, packSize);
      
      // Check Product.quantity (stored as decimal boxes)
      const availableStock = product.quantity || 0;
      
      if (availableStock < decimalQtyRequired) {
        insufficientStockItems.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          requiredBoxesPieces: item.sellQty,
          requiredDecimal: decimalQtyRequired,
          available: availableStock,
          shortage: Math.round((decimalQtyRequired - availableStock) * 10000) / 10000,
          packSize,
          reason: 'Insufficient stock'
        });
      } else {
        validationResults.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          productId: product._id,
          packSize,
          requiredBoxesPieces: item.sellQty,
          requiredDecimal: decimalQtyRequired,
          available: availableStock,
          status: 'valid'
        });
      }
    }
    
    // Return validation results WITHOUT deducting stock
    if (insufficientStockItems.length > 0) {
      console.log(`\n❌ [VALIDATION FAILED] ${insufficientStockItems.length} item(s) have insufficient stock`);
      
      return {
        success: false,
        message: `Cannot approve: ${insufficientStockItems.length} item(s) have insufficient stock`,
        pickListNumber: pickList.pickListNumber,
        itemsValidated: validationResults.length,
        itemsFailed: insufficientStockItems.length,
        insufficientStockItems,
        suggestion: 'Please add stock for the following items before approving this picklist'
      };
    }
    
    console.log(`\n✅ [VALIDATION PASSED] All ${validationResults.length} items have sufficient stock`);
    
    return {
      success: true,
      message: 'Stock validation passed - sufficient stock available',
      pickListNumber: pickList.pickListNumber,
      itemsValidated: validationResults.length,
      validationResults
    };
    
  } catch (error) {
    console.error('❌ Stock validation failed:', error);
    throw error;
  }
};

/**
 * Reduce stock by sell quantities (for driver load finalization)
 * IMPORTANT: Only call this when load is being FINALIZED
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
        message: 'Stock already reduced',
        alreadyReduced: true
      };
    }
    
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
      
      // Find product by item code (with MRP disambiguation)
      const product = await findProductByCodeWithMrp(actualCode, item.mrp);
      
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
      
      console.log(`✅ Product found: ${product.code}, quantity: ${product.quantity}, packSize: ${product.packSize}`);
      
      // Get packSize and convert boxes.pieces to decimal boxes
      const packSize = extractPackSize(product.packSize);
      const decimalQtyRequired = convertBoxesPiecesToDecimal(item.sellQty, packSize);
      
      // Check Product.quantity (stored as decimal boxes)
      const availableStock = product.quantity || 0;
      
      if (availableStock < decimalQtyRequired) {
        insufficientStockItems.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          requiredBoxesPieces: item.sellQty,
          requiredDecimal: decimalQtyRequired,
          available: availableStock,
          shortage: Math.round((decimalQtyRequired - availableStock) * 10000) / 10000,
          packSize,
          reason: 'Insufficient stock'
        });
      } else {
        validationResults.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          productId: product._id,
          packSize,
          requiredBoxesPieces: item.sellQty,
          requiredDecimal: decimalQtyRequired,
          available: availableStock,
          status: 'valid'
        });
      }
    }
    
    // FAIL FAST: If ANY item has insufficient stock, STOP
    if (insufficientStockItems.length > 0) {
      console.log(`\n❌ [Phase 1 FAILED] ${insufficientStockItems.length} item(s) have insufficient stock`);
      
      return {
        success: false,
        message: `Cannot approve: ${insufficientStockItems.length} item(s) have insufficient stock`,
        pickListNumber: pickList.pickListNumber,
        phase: 'validation',
        itemsValidated: validationResults.length,
        itemsFailed: insufficientStockItems.length,
        insufficientStockItems,
        suggestion: 'Please add stock for the following items before approving this picklist'
      };
    }
    
    console.log(`\n✅ [Phase 1 PASSED] All ${validationResults.length} items have sufficient stock`);
    
    // PHASE 2: ACTUAL STOCK REDUCTION
    console.log(`\n📦 [Phase 2] Reducing stock for validated items...`);
    
    const reductionLog = [];
    
    // Phase 2: Use validated items with converted decimal values
    for (const validItem of validationResults) {
      if (validItem.status !== 'valid') continue;
      
      const product = await Product.findById(validItem.productId);
      
      if (!product) {
        continue; // Should not happen due to Phase 1 validation
      }

      // Reduce Product.quantity using the CONVERTED decimal value
      const previousQty = product.quantity || 0;
      const qtyToDeduct = validItem.requiredDecimal; // Already converted from boxes.pieces
      product.quantity = Math.round((previousQty - qtyToDeduct) * 10000) / 10000;
      product.updatedAt = new Date();
      await product.save();
      
      reductionLog.push({
        itemCode: validItem.itemCode,
        itemName: validItem.itemName,
        packSize: validItem.packSize,
        boxesPiecesFormat: validItem.requiredBoxesPieces,
        decimalDeducted: qtyToDeduct,
        previousQty,
        newQty: product.quantity,
        success: true
      });
      
      console.log(`✅ Stock reduced for ${validItem.itemName}: ${validItem.requiredBoxesPieces} (boxes.pieces) = ${qtyToDeduct} (decimal). Previous: ${previousQty}, New: ${product.quantity}`);
    }
    
    // Mark picklist as stock reduced
    pickList.stockReduced = true;
    pickList.stockReducedAt = new Date();
    pickList.stockReductionError = null;
    await pickList.save();
    
    console.log(`\n✅ [Phase 2 COMPLETE] Stock reduced successfully for picklist: ${pickList.pickListNumber}`);
    
    return {
      success: true,
      message: 'Stock reduced successfully based on sell quantities (boxes.pieces converted)',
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
 * Reduce stock for an array of items directly (for picklist, counter sales, manual products, etc.)
 * IMPORTANT: sellQty is in boxes.pieces format (e.g., 11.06 = 11 boxes + 6 pieces)
 * Must convert to decimal boxes using product's packSize before deducting
 * @param {Array} items - Items to reduce stock for
 * @param {Object} session - Optional MongoDB session for transaction support
 */
export const reduceStockForItems = async (items, session = null) => {
  try {
    if (!items || items.length === 0) {
      return {
        success: true,
        message: 'No items to process',
        itemsProcessed: 0
      };
    }

    console.log(`\n📋 [Phase 1] Pre-validating stock for ${items.length} items (boxes.pieces format)...`);

    const validationResults = [];
    const insufficientStockItems = [];

    // Phase 1: Validate ALL items (convert boxes.pieces to decimal first)
    for (const item of items) {
      if (!item.sellQty || item.sellQty <= 0) {
        continue;
      }

      const actualCode = item.itemCode || item.itemName;

      // Find product by item code (with MRP disambiguation)
      const product = await findProductByCodeWithMrp(actualCode, item.mrp, session);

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

      // Get packSize for proper boxes.pieces arithmetic
      const packSize = extractPackSize(product.packSize);
      
      // Convert both to total pieces for comparison
      const availableQty = product.quantity || 0;
      const availablePieces = boxesPiecesToTotalPieces(availableQty, packSize);
      const requiredPieces = boxesPiecesToTotalPieces(item.sellQty, packSize);

      if (availablePieces < requiredPieces) {
        insufficientStockItems.push({
          itemCode: actualCode,
          itemName: item.itemName,
          requiredBoxesPieces: item.sellQty,
          requiredPieces: requiredPieces,
          availableBoxesPieces: availableQty,
          availablePieces: availablePieces,
          shortagePieces: requiredPieces - availablePieces,
          packSize
        });
      }

      validationResults.push({
        itemCode: actualCode,
        itemName: item.itemName,
        productId: product._id,
        packSize,
        requiredBoxesPieces: item.sellQty,
        requiredPieces,
        availableBoxesPieces: availableQty,
        availablePieces,
        status: availablePieces >= requiredPieces ? 'sufficient' : 'insufficient'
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

    // Phase 2: Actual stock reduction using proper boxes.pieces arithmetic
    console.log(`\n📦 [Phase 2] Reducing stock for validated items (using boxes.pieces arithmetic)...`);

    const reductionLog = [];

    for (const validItem of validationResults) {
      if (validItem.status !== 'sufficient') continue;
      
      // Use session if provided for transaction support
      const findByIdQuery = Product.findById(validItem.productId);
      const product = session ? await findByIdQuery.session(session) : await findByIdQuery;

      if (!product) {
        continue; // Should not happen due to Phase 1 validation
      }

      // PROPER boxes.pieces ARITHMETIC!
      // Convert to pieces, subtract, convert back to boxes.pieces
      // Example: 1000.00 - 5.06 with packSize 24 = 994.18
      const previousQty = product.quantity || 0;
      const qtyToDeduct = validItem.requiredBoxesPieces;
      const packSize = validItem.packSize;
      
      // Use proper boxes.pieces subtraction
      product.quantity = subtractBoxesPieces(previousQty, qtyToDeduct, packSize);
      product.updatedAt = new Date();
      
      // Save with session if provided for transaction support
      if (session) {
        await product.save({ session });
      } else {
        await product.save();
      }

      console.log(`✅ Stock reduced for ${validItem.itemCode}: ${qtyToDeduct} (boxes.pieces) with packSize ${packSize}. Previous: ${previousQty}, New: ${product.quantity}`);

      reductionLog.push({
        itemCode: validItem.itemCode,
        itemName: validItem.itemName,
        qtyDeducted: qtyToDeduct,
        packSize,
        previousQty,
        newQty: product.quantity,
        success: true
      });
    }

    console.log(`\n✅ [Phase 2 COMPLETE] Stock reduced successfully for ${reductionLog.length} items`);

    return {
      success: true,
      message: `Stock reduced successfully for ${reductionLog.length} items`,
      itemsProcessed: reductionLog.length,
      reductionLog
    };

  } catch (error) {
    console.error('❌ Stock reduction for items failed:', error);
    throw error;
  }
};

/**
 * OPTIMIZED: Reduce stock for multiple items using bulkWrite (2-10x faster)
 * Uses single DB roundtrip instead of N queries for N items
 * @param {Array} items - Array of items with itemCode and sellQty
 * @param {Object} session - Optional MongoDB session for transactions
 */
export const reduceStockForItemsBulk = async (items, session = null) => {
  try {
    if (!items || items.length === 0) {
      return { success: true, message: 'No items to process', itemsProcessed: 0 };
    }

    const startTime = Date.now();
    const insufficientItems = []; // Track items with insufficient stock
    console.log(`\n⚡ [BULK] Processing ${items.length} items for stock reduction...`);

    // Step 1: Get all unique item codes
    const itemCodes = [...new Set(items.map(i => i.itemCode || i.itemName).filter(Boolean))];
    
    // Step 2: Fetch ALL products in ONE query using $in (broader match for disambiguation)
    const products = await Product.find({
      $or: [
        { code: { $in: itemCodes } },
        { code: { $regex: `^(${itemCodes.join('|')})`, $options: 'i' } },  // Prefix match for MRP disambiguation
        { code: { $regex: `^(${itemCodes.join('|')})/`, $options: 'i' } },
        { code: { $regex: `/(${itemCodes.join('|')})$`, $options: 'i' } }
      ]
    }).session(session || null).lean();

    // Step 3: Create product lookup map with MRP disambiguation
    // Build map: code -> product (or code -> [products] when multiple match)
    const productMap = new Map();
    const productsByPrefix = new Map(); // code prefix -> [products] for MRP disambiguation
    
    products.forEach(p => {
      productMap.set(p.code, p);
      // Also map by partial codes (for slash-separated codes)
      const parts = p.code?.split('/') || [];
      parts.forEach(part => {
        if (!productMap.has(part)) productMap.set(part, p);
      });
    });
    
    // Build prefix map for MRP disambiguation.
    // IMPORTANT: Only use EXACT code matches here — prefix/startsWith is too broad
    // and would include unrelated products (e.g. KNW115NF when searching KNW115).
    // Slash-separated codes (TUP200/TUP200P) are already handled by productMap above.
    for (const code of itemCodes) {
      const matchingProducts = products.filter(p => p.code === code);
      if (matchingProducts.length > 1) {
        productsByPrefix.set(code, matchingProducts);
      }
    }

    console.log(`  📦 Found ${products.length} products for ${itemCodes.length} codes`);

    // Step 4: AGGREGATE sellQty for duplicate items (same product appearing multiple times)
    // This is critical - if same product appears twice, we need to add up all sellQty
    const aggregatedItems = new Map(); // productId -> { product, totalSellQty, items }
    
    for (const item of items) {
      if (!item.sellQty || item.sellQty <= 0) continue;

      const code = item.itemCode || item.itemName;
      let product = productMap.get(code);

      // MRP disambiguation: if multiple products share this exact code, use MRP to pick correct one.
      // FIX: Product MRP is stored as string e.g. "RS. 18" — must strip non-numeric chars before parseFloat.
      if (item.mrp && productsByPrefix.has(code)) {
        const candidates = productsByPrefix.get(code);
        const mrpNum = parseFloat(item.mrp); // item.mrp from PDF is already a number
        const mrpMatch = candidates.find(p => {
          const productMrp = parseFloat(String(p.mrp || '').replace(/[^\d.]/g, '')) || 0;
          return Math.abs(productMrp - mrpNum) < 0.01;
        });
        if (mrpMatch) {
          console.log(`  ✅ MRP disambiguation (bulk): Code "${code}" + MRP ₹${mrpNum} → matched "${mrpMatch.code}" (${mrpMatch.brandFullName})`);
          product = mrpMatch;
        } else {
          console.warn(`  ⚠️  MRP disambiguation (bulk): No match for code "${code}" MRP ₹${mrpNum} among ${candidates.length} products — using first`);
        }
      }

      if (!product) {
        // Will handle missing products in the next step
        continue;
      }

      const productId = product._id.toString();
      const packSize = extractPackSize(product.packSize);
      
      if (aggregatedItems.has(productId)) {
        // Same product already seen - add sellQty using boxes.pieces arithmetic
        const existing = aggregatedItems.get(productId);
        const existingPieces = boxesPiecesToTotalPieces(existing.totalSellQty, packSize);
        const additionalPieces = boxesPiecesToTotalPieces(item.sellQty, packSize);
        existing.totalSellQty = totalPiecesToBoxesPieces(existingPieces + additionalPieces, packSize);
        existing.items.push(item);
        console.log(`  🔄 Aggregating ${code}: existing ${existing.totalSellQty - item.sellQty} + new ${item.sellQty} = ${existing.totalSellQty}`);
      } else {
        aggregatedItems.set(productId, {
          product,
          code,
          totalSellQty: item.sellQty,
          packSize,
          items: [item]
        });
      }
    }

    console.log(`  📊 Aggregated to ${aggregatedItems.size} unique products from ${items.length} items`);

    // Step 5: Check for missing products
    for (const item of items) {
      if (!item.sellQty || item.sellQty <= 0) continue;
      const code = item.itemCode || item.itemName;
      const product = productMap.get(code);
      if (!product) {
        insufficientItems.push({
          itemCode: code,
          itemName: item.itemName,
          required: item.sellQty,
          available: 0,
          reason: 'Product not found'
        });
      }
    }

    // Step 6: Validate all aggregated items and prepare bulk operations
    const bulkOps = [];
    const reductionLog = [];

    for (const [productId, aggData] of aggregatedItems) {
      const { product, code, totalSellQty, packSize } = aggData;

      const availablePieces = boxesPiecesToTotalPieces(product.quantity || 0, packSize);
      const requiredPieces = boxesPiecesToTotalPieces(totalSellQty, packSize);

      if (availablePieces < requiredPieces) {
        insufficientItems.push({
          itemCode: code,
          itemName: code,
          required: totalSellQty,
          available: product.quantity,
          shortage: totalPiecesToBoxesPieces(requiredPieces - availablePieces, packSize)
        });
        continue;
      }

      // Calculate new quantity using boxes.pieces arithmetic with AGGREGATED sellQty
      const newQty = subtractBoxesPieces(product.quantity, totalSellQty, packSize);

      // Add to bulk operations
      bulkOps.push({
        updateOne: {
          filter: { _id: product._id },
          update: { 
            $set: { 
              quantity: newQty,
              updatedAt: new Date()
            }
          }
        }
      });

      reductionLog.push({
        itemCode: code,
        previousQty: product.quantity,
        deducted: totalSellQty,
        newQty,
        packSize,
        aggregatedFrom: aggData.items.length // How many items were aggregated
      });
    }

    // Step 7: Check for insufficient stock
    if (insufficientItems.length > 0) {
      return {
        success: false,
        message: 'Insufficient stock for some items',
        insufficientItems
      };
    }

    // Step 8: Execute bulk update in SINGLE operation
    if (bulkOps.length > 0) {
      const bulkResult = session 
        ? await Product.bulkWrite(bulkOps, { session })
        : await Product.bulkWrite(bulkOps);
      
      console.log(`  ✅ Bulk updated ${bulkResult.modifiedCount} products in ${Date.now() - startTime}ms`);
    }

    return {
      success: true,
      message: `Stock reduced for ${reductionLog.length} unique products (from ${items.length} items)`,
      itemsProcessed: reductionLog.length,
      timeMs: Date.now() - startTime,
      reductionLog
    };

  } catch (error) {
    console.error('❌ Bulk stock reduction failed:', error);
    throw error;
  }
};

/**
 * Add back returned stock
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
        
        // Add back to Product.quantity using boxes.pieces arithmetic (SINGLE SOURCE OF TRUTH)
        const previousQty = product.quantity || 0;
        const packSize = extractPackSize(product.packSize);
        product.quantity = addBoxesPieces(previousQty, itemReturnedQty, packSize);
        product.updatedAt = new Date();
        await product.save();
        
        // Update item return tracking
        item.returnedFullQty = itemReturnedQty;
        
        addBackLog.push({
          itemCode: item.itemCode,
          itemName: item.itemName,
          qtyAdded: itemReturnedQty,
          previousQty,
          newQty: product.quantity
        });
        
        console.log(`✅ Added back ${itemReturnedQty} units of ${item.itemName} (Pack: ${packSize}). New quantity: ${product.quantity}`);
        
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

/**
 * RESTORE Stock for multiple items (Add stock back to inventory)
 * Used when cancelling/deleting a finalized driver load
 * Uses proper boxes.pieces arithmetic
 * @param {Array} items - Array of items with itemCode, itemName, sellQty (qty to add back)
 * @param {Object} session - Optional MongoDB session for transactions
 */
export const restoreStockForItems = async (items, session = null) => {
  try {
    if (!items || items.length === 0) {
      return {
        success: true,
        message: 'No items to restore',
        itemsProcessed: 0
      };
    }

    console.log(`\n📦 [RESTORE] Adding back stock for ${items.length} items (boxes.pieces format)...`);

    const restorationLog = [];
    const errors = [];

    for (const item of items) {
      if (!item.sellQty || item.sellQty <= 0) {
        continue;
      }

      const actualCode = item.itemCode || item.itemName;

      try {
        // Use MRP-aware lookup so duplicate codes (e.g. KNW115) restore to the correct product
        const product = await findProductByCodeWithMrp(actualCode, item.mrp ?? null, session);

        if (!product) {
          errors.push({
            itemCode: actualCode,
            itemName: item.itemName,
            qty: item.sellQty,
            reason: 'Product not found - cannot restore'
          });
          continue;
        }

        // Get packSize for proper boxes.pieces arithmetic
        const packSize = extractPackSize(product.packSize);
        
        // PROPER boxes.pieces ARITHMETIC - ADD stock back
        const previousQty = product.quantity || 0;
        const qtyToRestore = item.sellQty;
        
        // Use proper boxes.pieces addition
        product.quantity = addBoxesPieces(previousQty, qtyToRestore, packSize);
        product.updatedAt = new Date();
        
        // Save with session if provided for transaction support
        if (session) {
          await product.save({ session });
        } else {
          await product.save();
        }

        console.log(`✅ Stock RESTORED for ${actualCode}: +${qtyToRestore} (boxes.pieces) with packSize ${packSize}. Previous: ${previousQty}, New: ${product.quantity}`);

        restorationLog.push({
          itemCode: actualCode,
          itemName: item.itemName,
          qtyRestored: qtyToRestore,
          packSize,
          previousQty,
          newQty: product.quantity,
          success: true
        });
      } catch (itemError) {
        errors.push({
          itemCode: actualCode,
          itemName: item.itemName,
          qty: item.sellQty,
          reason: itemError.message
        });
      }
    }

    console.log(`\n✅ [RESTORE COMPLETE] Stock restored for ${restorationLog.length} items`);
    if (errors.length > 0) {
      console.log(`⚠️ ${errors.length} items could not be restored`);
    }

    return {
      success: true,
      message: `Stock restored for ${restorationLog.length} items`,
      itemsProcessed: restorationLog.length,
      restorationLog,
      errors: errors.length > 0 ? errors : undefined
    };

  } catch (error) {
    console.error('❌ Stock restoration for items failed:', error);
    throw error;
  }
};

/**
 * RESTORE Stock using bulkWrite (optimized for many items)
 * @param {Array} items - Array of items with itemCode, itemName, sellQty
 * @param {Object} session - Optional MongoDB session for transactions
 */
export const restoreStockForItemsBulk = async (items, session = null) => {
  try {
    if (!items || items.length === 0) {
      return { success: true, message: 'No items to restore', itemsProcessed: 0 };
    }

    const startTime = Date.now();
    console.log(`\n⚡ [BULK RESTORE] Starting stock restoration for ${items.length} items...`);

    // Step 1: Get all unique item codes
    const itemCodes = [...new Set(items.map(item => item.itemCode || item.itemName))];
    
    // Step 2: Fetch all products in ONE query
    const products = await Product.find({
      $or: itemCodes.flatMap(code => [
        { code: code },
        { code: { $regex: `^${code}/`, $options: 'i' } },
        { code: { $regex: `/${code}$`, $options: 'i' } }
      ])
    }).session(session);

    // Create lookup map (primary: exact code, secondary: slash-separated codes)
    const productMap = new Map();
    const productsByDupeCode = new Map(); // code -> [products] when multiple share exact code
    products.forEach(p => {
      productMap.set(p.code, p);
      // Also map by slash-separated code parts
      itemCodes.forEach(code => {
        if (p.code.startsWith(code + '/') || p.code.endsWith('/' + code) || p.code === code) {
          productMap.set(code, p);
        }
      });
    });

    // Build MRP disambiguation map: EXACT code matches only
    for (const code of itemCodes) {
      const exactMatches = products.filter(p => p.code === code);
      if (exactMatches.length > 1) {
        productsByDupeCode.set(code, exactMatches);
      }
    }

    // Step 3: Build bulk operations
    const bulkOps = [];
    const restorationLog = [];
    const errors = [];

    for (const item of items) {
      if (!item.sellQty || item.sellQty <= 0) continue;
      
      const actualCode = item.itemCode || item.itemName;
      let product = productMap.get(actualCode);

      // MRP disambiguation for products sharing the same code (e.g. KNW115)
      if (item.mrp && productsByDupeCode.has(actualCode)) {
        const candidates = productsByDupeCode.get(actualCode);
        const mrpNum = parseFloat(item.mrp);
        const mrpMatch = candidates.find(p => {
          const productMrp = parseFloat(String(p.mrp || '').replace(/[^\d.]/g, '')) || 0;
          return Math.abs(productMrp - mrpNum) < 0.01;
        });
        if (mrpMatch) {
          console.log(`  ✅ MRP disambiguation (bulk restore): Code "${actualCode}" + MRP ₹${mrpNum} → "${mrpMatch.brandFullName}"`);
          product = mrpMatch;
        } else {
          console.warn(`  ⚠️  MRP disambiguation (bulk restore): No match for "${actualCode}" MRP ₹${mrpNum} — using first`);
        }
      }
      
      if (!product) {
        errors.push({ itemCode: actualCode, reason: 'Product not found' });
        continue;
      }

      const packSize = extractPackSize(product.packSize);
      const previousQty = product.quantity || 0;
      const newQty = addBoxesPieces(previousQty, item.sellQty, packSize);
      
      bulkOps.push({
        updateOne: {
          filter: { _id: product._id },
          update: { 
            $set: { 
              quantity: newQty,
              updatedAt: new Date()
            }
          }
        }
      });
      
      restorationLog.push({
        itemCode: actualCode,
        qtyRestored: item.sellQty,
        previousQty,
        newQty,
        packSize
      });
    }

    // Step 4: Execute bulk operation
    if (bulkOps.length > 0) {
      const bulkResult = session 
        ? await Product.bulkWrite(bulkOps, { session })
        : await Product.bulkWrite(bulkOps);
      
      console.log(`⚡ Bulk restore completed: ${bulkResult.modifiedCount} products updated`);
    }

    const timeMs = Date.now() - startTime;
    console.log(`✅ [BULK RESTORE COMPLETE] ${restorationLog.length} items in ${timeMs}ms`);

    return {
      success: true,
      message: `Stock restored for ${restorationLog.length} items`,
      itemsProcessed: restorationLog.length,
      timeMs,
      restorationLog,
      errors: errors.length > 0 ? errors : undefined
    };

  } catch (error) {
    console.error('❌ Bulk stock restoration failed:', error);
    throw error;
  }
};

