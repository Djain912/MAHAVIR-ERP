/**
 * Purchase Bill Service
 * Business logic for bill-wise stock management
 * IMPORTANT: Product.quantity remains the SINGLE SOURCE OF TRUTH for stock
 */

import PurchaseBill from '../models/PurchaseBill.js';
import Product from '../models/Product.js';
import mongoose from 'mongoose';

/**
 * Parse packSize string like "(Pack of 24)" to number
 */
export const parsePackSize = (packSizeStr) => {
  if (!packSizeStr) return 1;
  const match = packSizeStr.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 1;
};

/**
 * Create a new purchase bill with multiple products
 * Also updates Product.quantity for each product
 */
export const createPurchaseBill = async (billData, userId) => {
  console.log('📦 Creating purchase bill with data:', JSON.stringify(billData, null, 2));
  
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const { invoiceNumber, lrNumber, vehicleNumber, billDate, supplierName, items, notes } = billData;
    
    if (!invoiceNumber) {
      throw new Error('Invoice number is required');
    }
    
    if (!items || items.length === 0) {
      throw new Error('At least one product is required');
    }
    
    // Validate and prepare items
    const preparedItems = [];
    const productUpdates = [];
    
    for (const item of items) {
      // Accept both productId and product field names
      const productIdValue = item.productId || item.product;
      
      if (!productIdValue) {
        throw new Error('Each item must have a product ID');
      }
      
      const product = await Product.findById(productIdValue).session(session);
      
      if (!product) {
        throw new Error(`Product not found: ${productIdValue}`);
      }
      
      if (!product.active) {
        throw new Error(`Cannot add stock for inactive product: ${product.brandFullName || product.name}`);
      }
      
      const packSize = parsePackSize(product.packSize);
      // Accept both quantityBoxes and quantity field names
      const quantityBoxes = Number(item.quantityBoxes) || Number(item.quantity) || 0;
      const purchaseRate = Number(item.purchaseRate) || product.purchaseRate || 0;
      
      if (quantityBoxes <= 0) {
        throw new Error(`Each item must have a valid quantity`);
      }
      
      preparedItems.push({
        productId: product._id,
        productName: product.brandFullName || product.name,
        productCode: product.code,
        packSize,
        quantityBoxes,
        purchaseRate,
        totalAmount: quantityBoxes * purchaseRate,
        returnedPieces: 0,
        remainingBoxes: quantityBoxes,
        remainingDisplay: `${quantityBoxes}`,
        returnHistory: []
      });
      
      // Track product updates (add to Product.quantity)
      productUpdates.push({
        productId: product._id,
        addQuantity: quantityBoxes,
        newPurchaseRate: purchaseRate
      });
    }
    
    // Create the purchase bill
    const purchaseBill = new PurchaseBill({
      invoiceNumber,
      lrNumber: lrNumber || '',
      vehicleNumber: vehicleNumber || '',
      billDate: billDate || new Date(),
      supplierName: supplierName || 'Hindustan Coca-Cola',
      items: preparedItems,
      notes: notes || '',
      createdBy: userId,
      status: 'active'
    });
    
    // Calculate totals
    purchaseBill.totalBoxes = preparedItems.reduce((sum, item) => sum + item.quantityBoxes, 0);
    purchaseBill.totalAmount = preparedItems.reduce((sum, item) => sum + item.totalAmount, 0);
    purchaseBill.totalReturnedPieces = 0;
    
    await purchaseBill.save({ session });
    
    // Update Product.quantity for each product (SINGLE SOURCE OF TRUTH)
    for (const update of productUpdates) {
      await Product.findByIdAndUpdate(
        update.productId,
        {
          $inc: { quantity: update.addQuantity },
          $set: { 
            purchaseRate: update.newPurchaseRate,
            updatedAt: new Date()
          }
        },
        { session }
      );
    }
    
    await session.commitTransaction();
    session.endSession();
    
    // Populate and return the bill
    const populatedBill = await PurchaseBill.findById(purchaseBill._id)
      .populate('items.productId', 'brandFullName name code packSize mrp')
      .populate('createdBy', 'name');
    
    return {
      success: true,
      message: `Purchase bill created with ${items.length} product(s)`,
      data: populatedBill
    };
    
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    throw error;
  }
};

/**
 * Get all purchase bills with filtering and pagination
 */
export const getAllPurchaseBills = async (filters = {}) => {
  const query = {};
  
  if (filters.invoiceNumber) {
    query.invoiceNumber = { $regex: filters.invoiceNumber, $options: 'i' };
  }
  
  if (filters.status) {
    query.status = filters.status;
  }
  
  if (filters.startDate || filters.endDate) {
    query.billDate = {};
    if (filters.startDate) {
      query.billDate.$gte = new Date(filters.startDate);
    }
    if (filters.endDate) {
      query.billDate.$lte = new Date(filters.endDate);
    }
  }
  
  const page = parseInt(filters.page) || 1;
  const limit = parseInt(filters.limit) || 50;
  const skip = (page - 1) * limit;
  
  const bills = await PurchaseBill.find(query)
    .populate('items.productId', 'brandFullName name code packSize mrp')
    .populate('createdBy', 'name')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();
  
  const total = await PurchaseBill.countDocuments(query);
  
  return {
    success: true,
    data: bills,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  };
};

/**
 * Get a single purchase bill by ID
 */
export const getPurchaseBillById = async (billId) => {
  const bill = await PurchaseBill.findById(billId)
    .populate('items.productId', 'brandFullName name code packSize mrp quantity')
    .populate('createdBy', 'name')
    .populate('items.returnHistory.returnedBy', 'name');
  
  if (!bill) {
    throw new Error('Purchase bill not found');
  }
  
  return {
    success: true,
    data: bill
  };
};

/**
 * Return pieces from a specific product in a bill
 * This reduces Product.quantity accordingly
 * 
 * Example: If product has packSize=24, we have 100 boxes, and return 10 pieces:
 * - Total pieces = 100 * 24 = 2400
 * - After return = 2400 - 10 = 2390
 * - Remaining boxes = 2390 / 24 = 99.583... = 99 boxes + 14 pieces
 * - Display: "99.14" (99 boxes and 14 pieces)
 * - Product.quantity is reduced by: 10/24 = 0.4166... boxes
 */
export const returnPiecesFromBill = async (billId, itemIndex, returnData, userId) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const { pieces, reason } = returnData;
    
    if (!pieces || pieces <= 0) {
      throw new Error('Return quantity (pieces) must be greater than 0');
    }
    
    const bill = await PurchaseBill.findById(billId).session(session);
    
    if (!bill) {
      throw new Error('Purchase bill not found');
    }
    
    if (itemIndex < 0 || itemIndex >= bill.items.length) {
      throw new Error('Invalid item index');
    }
    
    const item = bill.items[itemIndex];
    const totalPieces = item.quantityBoxes * item.packSize;
    const maxReturnable = totalPieces - item.returnedPieces;
    
    if (pieces > maxReturnable) {
      throw new Error(`Cannot return ${pieces} pieces. Maximum returnable: ${maxReturnable} pieces (${(maxReturnable / item.packSize).toFixed(2)} boxes)`);
    }
    
    // Add to return history
    item.returnHistory.push({
      returnedPieces: pieces,
      reason: reason || 'Damaged/Return',
      returnedAt: new Date(),
      returnedBy: userId
    });
    
    // Update returned pieces count
    item.returnedPieces += pieces;
    
    // Calculate remaining
    const remainingPieces = totalPieces - item.returnedPieces;
    const fullBoxes = Math.floor(remainingPieces / item.packSize);
    const loosePieces = remainingPieces % item.packSize;
    
    item.remainingBoxes = remainingPieces / item.packSize;
    
    if (loosePieces > 0) {
      item.remainingDisplay = `${fullBoxes}.${loosePieces.toString().padStart(2, '0')}`;
    } else {
      item.remainingDisplay = `${fullBoxes}`;
    }
    
    // Update bill totals and status
    bill.totalReturnedPieces = bill.items.reduce((sum, i) => sum + i.returnedPieces, 0);
    bill.updatedBy = userId;
    
    // Check status
    const allReturned = bill.items.every(i => {
      const tp = i.quantityBoxes * i.packSize;
      return i.returnedPieces >= tp;
    });
    
    if (allReturned) {
      bill.status = 'full-return';
    } else if (bill.totalReturnedPieces > 0) {
      bill.status = 'partial-return';
    }
    
    await bill.save({ session });
    
    // Update Product.quantity - reduce by the boxes equivalent
    // pieces / packSize = boxes to reduce
    const boxesToReduce = pieces / item.packSize;
    
    await Product.findByIdAndUpdate(
      item.productId,
      {
        $inc: { quantity: -boxesToReduce },
        $set: { updatedAt: new Date() }
      },
      { session }
    );
    
    await session.commitTransaction();
    session.endSession();
    
    // Return updated bill
    const updatedBill = await PurchaseBill.findById(billId)
      .populate('items.productId', 'brandFullName name code packSize mrp quantity')
      .populate('createdBy', 'name');
    
    return {
      success: true,
      message: `Returned ${pieces} pieces (${boxesToReduce.toFixed(2)} boxes) from ${item.productName}`,
      data: {
        bill: updatedBill,
        returnDetails: {
          productName: item.productName,
          packSize: item.packSize,
          returnedPieces: pieces,
          boxesEquivalent: boxesToReduce,
          newRemainingDisplay: item.remainingDisplay,
          totalReturnedPieces: item.returnedPieces
        }
      }
    };
    
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    throw error;
  }
};

/**
 * Get purchase summary by product
 * Shows total purchased, returned, and remaining for each product
 */
export const getPurchaseSummaryByProduct = async () => {
  const summary = await PurchaseBill.aggregate([
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.productId',
        productName: { $first: '$items.productName' },
        productCode: { $first: '$items.productCode' },
        packSize: { $first: '$items.packSize' },
        totalBoxesPurchased: { $sum: '$items.quantityBoxes' },
        totalPiecesReturned: { $sum: '$items.returnedPieces' },
        totalAmount: { $sum: '$items.totalAmount' },
        billCount: { $sum: 1 }
      }
    },
    {
      $addFields: {
        totalPiecesPurchased: { $multiply: ['$totalBoxesPurchased', '$packSize'] },
        remainingPieces: { 
          $subtract: [
            { $multiply: ['$totalBoxesPurchased', '$packSize'] },
            '$totalPiecesReturned'
          ]
        }
      }
    },
    {
      $addFields: {
        remainingBoxes: { $divide: ['$remainingPieces', '$packSize'] }
      }
    },
    { $sort: { productName: 1 } }
  ]);
  
  // Format remaining display for each product
  const formattedSummary = summary.map(item => {
    const fullBoxes = Math.floor(item.remainingPieces / item.packSize);
    const loosePieces = item.remainingPieces % item.packSize;
    let remainingDisplay;
    
    if (loosePieces > 0) {
      remainingDisplay = `${fullBoxes}.${loosePieces.toString().padStart(2, '0')}`;
    } else {
      remainingDisplay = `${fullBoxes}`;
    }
    
    return {
      ...item,
      remainingDisplay
    };
  });
  
  return {
    success: true,
    data: formattedSummary
  };
};

/**
 * Get bill statistics
 */
export const getBillStats = async (startDate, endDate) => {
  const query = {};
  
  if (startDate || endDate) {
    query.billDate = {};
    if (startDate) query.billDate.$gte = new Date(startDate);
    if (endDate) query.billDate.$lte = new Date(endDate);
  }
  
  const stats = await PurchaseBill.aggregate([
    { $match: query },
    {
      $group: {
        _id: null,
        totalBills: { $sum: 1 },
        totalBoxes: { $sum: '$totalBoxes' },
        totalAmount: { $sum: '$totalAmount' },
        totalReturnedPieces: { $sum: '$totalReturnedPieces' },
        activeBills: {
          $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] }
        },
        partialReturnBills: {
          $sum: { $cond: [{ $eq: ['$status', 'partial-return'] }, 1, 0] }
        },
        fullReturnBills: {
          $sum: { $cond: [{ $eq: ['$status', 'full-return'] }, 1, 0] }
        }
      }
    }
  ]);
  
  return {
    success: true,
    data: stats[0] || {
      totalBills: 0,
      totalBoxes: 0,
      totalAmount: 0,
      totalReturnedPieces: 0,
      activeBills: 0,
      partialReturnBills: 0,
      fullReturnBills: 0
    }
  };
};

/**
 * Delete a purchase bill (also reverses Product.quantity)
 * Only allowed if no returns have been made
 */
export const deletePurchaseBill = async (billId, userId) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const bill = await PurchaseBill.findById(billId).session(session);
    
    if (!bill) {
      throw new Error('Purchase bill not found');
    }
    
    if (bill.totalReturnedPieces > 0) {
      throw new Error('Cannot delete a bill with returns. Please reverse returns first.');
    }
    
    // Reverse Product.quantity for each item
    for (const item of bill.items) {
      await Product.findByIdAndUpdate(
        item.productId,
        {
          $inc: { quantity: -item.quantityBoxes },
          $set: { updatedAt: new Date() }
        },
        { session }
      );
    }
    
    // Delete the bill
    await PurchaseBill.findByIdAndDelete(billId).session(session);
    
    await session.commitTransaction();
    session.endSession();
    
    return {
      success: true,
      message: `Purchase bill ${bill.invoiceNumber} deleted and stock reversed`
    };
    
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    throw error;
  }
};

/**
 * Standalone return: return any product by productId (not tied to a specific bill item)
 * Accepts pieces count, deducts from Product.quantity, and logs as a standalone return bill
 */
export const returnProductStandalone = async (returnData, userId) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const { productId, pieces, reason } = returnData;
    
    if (!productId) throw new Error('Product ID is required');
    if (!pieces || pieces <= 0) throw new Error('Return quantity (pieces) must be greater than 0');
    
    const product = await Product.findById(productId).session(session);
    if (!product) throw new Error('Product not found');
    
    const packSize = parsePackSize(product.packSize);
    const boxesEquivalent = pieces / packSize;
    
    // Don't allow returning more than current stock
    if (boxesEquivalent > product.quantity) {
      throw new Error(`Cannot return ${pieces} pcs (${boxesEquivalent.toFixed(2)} boxes). Current stock: ${product.quantity} boxes`);
    }
    
    // Deduct from product quantity
    await Product.findByIdAndUpdate(
      productId,
      {
        $inc: { quantity: -boxesEquivalent },
        $set: { updatedAt: new Date() }
      },
      { session }
    );
    
    // Create a standalone return bill for record keeping
    const fullBoxes = Math.floor(pieces / packSize);
    const loosePieces = pieces % packSize;
    const remainingAfter = product.quantity - boxesEquivalent;
    
    const returnBill = new PurchaseBill({
      invoiceNumber: `RET-${Date.now()}`,
      billDate: new Date(),
      supplierName: 'Standalone Return',
      items: [{
        productId: product._id,
        productName: product.brandFullName || product.name,
        productCode: product.code,
        packSize,
        quantityBoxes: 0,
        purchaseRate: product.purchaseRate || 0,
        totalAmount: 0,
        returnedPieces: pieces,
        remainingBoxes: 0,
        remainingDisplay: '0',
        returnHistory: [{
          returnedPieces: pieces,
          reason: reason || 'Standalone Return',
          returnedAt: new Date(),
          returnedBy: userId
        }]
      }],
      totalBoxes: 0,
      totalAmount: 0,
      totalReturnedPieces: pieces,
      status: 'full-return',
      notes: `Standalone return: ${pieces} pcs (${fullBoxes} boxes + ${loosePieces} pcs) of ${product.brandFullName || product.name}. Reason: ${reason || 'Return'}`,
      createdBy: userId
    });
    
    await returnBill.save({ session });
    
    await session.commitTransaction();
    session.endSession();
    
    return {
      success: true,
      message: `Returned ${pieces} pcs (${fullBoxes} boxes + ${loosePieces} pcs) of ${product.brandFullName || product.name}`,
      data: {
        productName: product.brandFullName || product.name,
        packSize,
        returnedPieces: pieces,
        boxesEquivalent,
        remainingStock: remainingAfter
      }
    };
    
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    throw error;
  }
};

/**
 * Return any product within an existing purchase bill
 * Adds the product as a new return-only line item to the bill and deducts Product.quantity
 */
export const returnAnyProductInBill = async (billId, returnData, userId) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const { productId, pieces, reason } = returnData;
    
    if (!productId) throw new Error('Product ID is required');
    if (!pieces || pieces <= 0) throw new Error('Return quantity (pieces) must be greater than 0');
    
    const bill = await PurchaseBill.findById(billId).session(session);
    if (!bill) throw new Error('Purchase bill not found');
    
    const product = await Product.findById(productId).session(session);
    if (!product) throw new Error('Product not found');
    
    const packSize = parsePackSize(product.packSize);
    const boxesEquivalent = pieces / packSize;
    
    // Don't allow returning more than current stock
    if (boxesEquivalent > product.quantity) {
      throw new Error(`Cannot return ${pieces} pcs (${boxesEquivalent.toFixed(2)} boxes). Current stock: ${product.quantity} boxes`);
    }
    
    // Check if this product already exists in the bill
    const existingIdx = bill.items.findIndex(i => i.productId.toString() === productId.toString());
    
    if (existingIdx >= 0) {
      // Product exists in bill - treat as normal return on that item
      const item = bill.items[existingIdx];
      const totalPieces = item.quantityBoxes * item.packSize;
      const maxReturnable = totalPieces - item.returnedPieces;
      
      if (pieces > maxReturnable) {
        throw new Error(`Product already in bill. Max returnable from bill: ${maxReturnable} pcs. Use standalone return for more.`);
      }
      
      item.returnHistory.push({
        returnedPieces: pieces,
        reason: reason || 'Return',
        returnedAt: new Date(),
        returnedBy: userId
      });
      
      item.returnedPieces += pieces;
      
      const remainingPieces = totalPieces - item.returnedPieces;
      const fullBoxes = Math.floor(remainingPieces / item.packSize);
      const loosePieces = remainingPieces % item.packSize;
      item.remainingBoxes = remainingPieces / item.packSize;
      item.remainingDisplay = loosePieces > 0 ? `${fullBoxes}.${loosePieces.toString().padStart(2, '0')}` : `${fullBoxes}`;
    } else {
      // Product NOT in bill - add as a return-only line item (quantityBoxes = 0)
      const fullBoxes = Math.floor(pieces / packSize);
      const loosePieces = pieces % packSize;
      
      bill.items.push({
        productId: product._id,
        productName: product.brandFullName || product.name,
        productCode: product.code,
        packSize,
        quantityBoxes: 0,
        purchaseRate: product.purchaseRate || 0,
        totalAmount: 0,
        returnedPieces: pieces,
        remainingBoxes: 0,
        remainingDisplay: '0',
        returnHistory: [{
          returnedPieces: pieces,
          reason: reason || 'Return (not in original bill)',
          returnedAt: new Date(),
          returnedBy: userId
        }]
      });
    }
    
    // Update bill totals
    bill.totalReturnedPieces = bill.items.reduce((sum, i) => sum + i.returnedPieces, 0);
    bill.updatedBy = userId;
    
    const allReturned = bill.items.every(i => {
      const tp = i.quantityBoxes * i.packSize;
      return tp === 0 || i.returnedPieces >= tp;
    });
    
    if (allReturned && bill.items.some(i => i.quantityBoxes > 0)) {
      bill.status = 'full-return';
    } else if (bill.totalReturnedPieces > 0) {
      bill.status = 'partial-return';
    }
    
    await bill.save({ session });
    
    // Deduct from Product.quantity
    await Product.findByIdAndUpdate(
      productId,
      {
        $inc: { quantity: -boxesEquivalent },
        $set: { updatedAt: new Date() }
      },
      { session }
    );
    
    await session.commitTransaction();
    session.endSession();
    
    const updatedBill = await PurchaseBill.findById(billId)
      .populate('items.productId', 'brandFullName name code packSize mrp quantity')
      .populate('createdBy', 'name');
    
    return {
      success: true,
      message: `Returned ${pieces} pcs of ${product.brandFullName || product.name} in bill ${bill.invoiceNumber}`,
      data: {
        bill: updatedBill,
        returnDetails: {
          productName: product.brandFullName || product.name,
          packSize,
          returnedPieces: pieces,
          boxesEquivalent
        }
      }
    };
    
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    throw error;
  }
};
