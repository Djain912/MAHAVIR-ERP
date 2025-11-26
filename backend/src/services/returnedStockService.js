/**
 * Returned Stock Service
 * Handles returned stock from pick lists and RGB tracking with admin approval
 */

import PickListExtracted from '../models/PickListExtracted.js';
import RGBTracking from '../models/RGBTracking.js';
import StockIn from '../models/StockIn.js';
import Product from '../models/Product.js';
import Driver from '../models/Driver.js';

/**
 * Calculate and prepare returned stock from pick list extraction
 * @param {String} pickListId - Pick list ID
 * @returns {Object} - Prepared returned stock data
 */
export const prepareReturnedStock = async (pickListId) => {
  try {
    const pickList = await PickListExtracted.findById(pickListId);
    
    if (!pickList) {
      throw new Error('Pick list not found');
    }
    
    const returnedStock = [];
    
    // Calculate returned quantity for each item
    for (const item of pickList.items) {
      const returnedQty = item.loQty - item.sellQty;
      
      if (returnedQty > 0) {
        // Find product by item code
        const product = await Product.findOne({ code: item.itemCode });
        
        returnedStock.push({
          productId: product?._id,
          itemCode: item.itemCode,
          itemName: item.itemName,
          loadQty: item.loQty,
          sellQty: item.sellQty,
          returnedQty: returnedQty
        });
      }
    }
    
    // Update pick list with returned stock data
    pickList.returnedStock = returnedStock;
    pickList.approvalStatus = 'pending';
    await pickList.save();
    
    return {
      pickListId: pickList._id,
      pickListNumber: pickList.pickListNumber,
      returnedStock,
      totalItems: returnedStock.length,
      totalReturnedQty: returnedStock.reduce((sum, item) => sum + item.returnedQty, 0)
    };
  } catch (error) {
    console.error('Error preparing returned stock:', error);
    throw error;
  }
};

/**
 * Calculate and prepare RGB tracking data from pick list
 * @param {String} pickListId - Pick list ID
 * @param {String} driverId - Driver ID
 * @returns {Object} - RGB tracking data
 */
export const prepareRGBTracking = async (pickListId, driverId) => {
  try {
    const pickList = await PickListExtracted.findById(pickListId);
    
    if (!pickList) {
      throw new Error('Pick list not found');
    }
    
    const driver = await Driver.findById(driverId);
    
    if (!driver) {
      throw new Error('Driver not found');
    }
    
    // Calculate RGB items
    const rgbItems = [];
    let totalRgbLoad = 0;
    let totalRgbSell = 0;
    let totalRgbReturned = 0;
    
    for (const item of pickList.items) {
      const rgbLoad = item.loQty || 0;
      const rgbSell = item.sellQty || 0;
      const rgbReturned = rgbLoad - rgbSell;
      
      if (rgbReturned > 0) {
        const product = await Product.findOne({ code: item.itemCode });
        
        rgbItems.push({
          productId: product?._id,
          productName: item.itemName,
          rgbLoad: rgbLoad,
          rgbSell: rgbSell,
          rgbReturned: rgbReturned,
          damaged: 0, // Can be updated later by admin
          netToAddBack: rgbReturned
        });
        
        totalRgbLoad += rgbLoad;
        totalRgbSell += rgbSell;
        totalRgbReturned += rgbReturned;
      }
    }
    
    // Create RGB tracking record
    const rgbTracking = new RGBTracking({
      pickListId: pickList._id,
      pickListNumber: pickList.pickListNumber,
      date: pickList.loadOutDate,
      driverId: driver._id,
      driverName: driver.name,
      vehicleNumber: pickList.vehicleNumber,
      totalLoadedCrates: totalRgbLoad,
      totalSoldCrates: totalRgbSell,
      returnedFullCrates: totalRgbReturned,
      rgbItems: rgbItems,
      approvalStatus: 'pending',
      status: 'pending_approval'
    });
    
    await rgbTracking.save();
    
    // Link RGB tracking to pick list
    pickList.rgbTrackingId = rgbTracking._id;
    await pickList.save();
    
    return {
      rgbTrackingId: rgbTracking._id,
      pickListNumber: pickList.pickListNumber,
      driverName: driver.name,
      totalRgbReturned,
      rgbItems
    };
  } catch (error) {
    console.error('Error preparing RGB tracking:', error);
    throw error;
  }
};

/**
 * Approve returned stock and add to inventory
 * @param {String} pickListId - Pick list ID
 * @param {String} userId - Admin user ID
 * @returns {Object} - Inventory update result
 */
export const approveAndAddReturnedStock = async (pickListId, userId) => {
  try {
    const pickList = await PickListExtracted.findById(pickListId);
    
    if (!pickList) {
      throw new Error('Pick list not found');
    }
    
    if (pickList.approvalStatus === 'approved') {
      throw new Error('Returned stock already approved and added');
    }
    
    if (!pickList.returnedStock || pickList.returnedStock.length === 0) {
      throw new Error('No returned stock to add');
    }
    
    const addedItems = [];
    
    // Add each returned item back to inventory
    for (const item of pickList.returnedStock) {
      if (item.returnedQty > 0 && item.productId) {
        // Find existing stock or create new entry
        let stock = await StockIn.findOne({ 
          productId: item.productId,
          active: true
        }).sort({ createdAt: -1 });
        
        if (stock) {
          // Update existing stock
          stock.remainingQuantity += item.returnedQty;
          stock.returnSource = 'picklist_return';
          stock.sourceReference = pickList._id;
          stock.sourceType = 'PickListExtracted';
          await stock.save();
          
          addedItems.push({
            productId: item.productId,
            itemCode: item.itemCode,
            itemName: item.itemName,
            quantityAdded: item.returnedQty,
            stockId: stock._id
          });
        } else {
          // Create new stock entry
          const product = await Product.findById(item.productId);
          
          const newStock = new StockIn({
            productId: item.productId,
            productName: product?.name || item.itemName,
            quantity: item.returnedQty,
            remainingQuantity: item.returnedQty,
            purchasePrice: product?.purchasePrice || 0,
            sellingPrice: product?.sellingPrice || 0,
            returnSource: 'picklist_return',
            sourceReference: pickList._id,
            sourceType: 'PickListExtracted',
            active: true
          });
          
          await newStock.save();
          
          addedItems.push({
            productId: item.productId,
            itemCode: item.itemCode,
            itemName: item.itemName,
            quantityAdded: item.returnedQty,
            stockId: newStock._id
          });
        }
      }
    }
    
    // Mark as approved and added to inventory
    pickList.approvalStatus = 'approved';
    pickList.approvedBy = userId;
    pickList.approvedAt = new Date();
    pickList.addedToInventory = true;
    pickList.addedToInventoryAt = new Date();
    pickList.addedToInventoryBy = userId;
    
    await pickList.save();
    
    return {
      success: true,
      pickListNumber: pickList.pickListNumber,
      itemsAdded: addedItems.length,
      totalQtyAdded: addedItems.reduce((sum, item) => sum + item.quantityAdded, 0),
      addedItems
    };
  } catch (error) {
    console.error('Error approving and adding returned stock:', error);
    throw error;
  }
};

/**
 * Approve RGB tracking and add to inventory
 * @param {String} rgbTrackingId - RGB tracking ID
 * @param {String} userId - Admin user ID
 * @returns {Object} - Inventory update result
 */
export const approveAndAddRGBStock = async (rgbTrackingId, userId) => {
  try {
    const rgbTracking = await RGBTracking.findById(rgbTrackingId);
    
    if (!rgbTracking) {
      throw new Error('RGB tracking record not found');
    }
    
    if (rgbTracking.approvalStatus === 'approved') {
      throw new Error('RGB stock already approved and added');
    }
    
    const addedItems = [];
    
    // Add each RGB item back to inventory
    for (const item of rgbTracking.rgbItems) {
      if (item.netToAddBack > 0 && item.productId) {
        // Find existing stock or create new entry
        let stock = await StockIn.findOne({ 
          productId: item.productId,
          active: true
        }).sort({ createdAt: -1 });
        
        if (stock) {
          // Update existing stock
          stock.remainingQuantity += item.netToAddBack;
          stock.returnSource = 'rgb_return';
          stock.sourceReference = rgbTracking._id;
          stock.sourceType = 'RGBTracking';
          await stock.save();
          
          addedItems.push({
            productId: item.productId,
            productName: item.productName,
            quantityAdded: item.netToAddBack,
            stockId: stock._id
          });
        } else {
          // Create new stock entry for RGB
          const product = await Product.findById(item.productId);
          
          const newStock = new StockIn({
            productId: item.productId,
            productName: product?.name || item.productName,
            quantity: item.netToAddBack,
            remainingQuantity: item.netToAddBack,
            purchasePrice: product?.purchasePrice || 0,
            sellingPrice: product?.sellingPrice || 0,
            returnSource: 'rgb_return',
            sourceReference: rgbTracking._id,
            sourceType: 'RGBTracking',
            active: true
          });
          
          await newStock.save();
          
          addedItems.push({
            productId: item.productId,
            productName: item.productName,
            quantityAdded: item.netToAddBack,
            stockId: newStock._id
          });
        }
      }
    }
    
    // Mark as approved and added to inventory
    await rgbTracking.approveForInventory(userId);
    await rgbTracking.markAddedToInventory(userId);
    
    return {
      success: true,
      pickListNumber: rgbTracking.pickListNumber,
      driverName: rgbTracking.driverName,
      itemsAdded: addedItems.length,
      totalQtyAdded: addedItems.reduce((sum, item) => sum + item.quantityAdded, 0),
      addedItems
    };
  } catch (error) {
    console.error('Error approving and adding RGB stock:', error);
    throw error;
  }
};

/**
 * Reject returned stock
 * @param {String} pickListId - Pick list ID
 * @param {String} userId - Admin user ID
 * @param {String} reason - Rejection reason
 */
export const rejectReturnedStock = async (pickListId, userId, reason) => {
  try {
    const pickList = await PickListExtracted.findById(pickListId);
    
    if (!pickList) {
      throw new Error('Pick list not found');
    }
    
    pickList.approvalStatus = 'rejected';
    pickList.approvedBy = userId;
    pickList.approvedAt = new Date();
    pickList.rejectionReason = reason;
    
    await pickList.save();
    
    return {
      success: true,
      pickListNumber: pickList.pickListNumber,
      message: 'Returned stock rejected'
    };
  } catch (error) {
    console.error('Error rejecting returned stock:', error);
    throw error;
  }
};

/**
 * Reject RGB tracking
 * @param {String} rgbTrackingId - RGB tracking ID
 * @param {String} userId - Admin user ID
 * @param {String} reason - Rejection reason
 */
export const rejectRGBStock = async (rgbTrackingId, userId, reason) => {
  try {
    const rgbTracking = await RGBTracking.findById(rgbTrackingId);
    
    if (!rgbTracking) {
      throw new Error('RGB tracking record not found');
    }
    
    await rgbTracking.rejectForInventory(reason, userId);
    
    return {
      success: true,
      pickListNumber: rgbTracking.pickListNumber,
      message: 'RGB stock rejected'
    };
  } catch (error) {
    console.error('Error rejecting RGB stock:', error);
    throw error;
  }
};

/**
 * Get pending approvals for returned stock and RGB
 * @param {Object} filters - Date, driver filters
 * @returns {Object} - Pending approvals data
 */
export const getPendingApprovals = async (filters = {}) => {
  try {
    const { date, driverId } = filters;
    
    // Build query
    const query = { approvalStatus: 'pending', active: true };
    
    if (date) {
      const targetDate = new Date(date);
      const startOfDay = new Date(targetDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(targetDate);
      endOfDay.setHours(23, 59, 59, 999);
      
      query.loadOutDate = { $gte: startOfDay, $lte: endOfDay };
    }
    
    // Get pending pick lists with returned stock
    const pendingPickLists = await PickListExtracted.find(query)
      .populate('approvedBy', 'name')
      .sort({ loadOutDate: -1 })
      .lean();
    
    // Get pending RGB tracking
    const rgbQuery = { approvalStatus: 'pending' };
    
    if (date) {
      const targetDate = new Date(date);
      const startOfDay = new Date(targetDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(targetDate);
      endOfDay.setHours(23, 59, 59, 999);
      
      rgbQuery.date = { $gte: startOfDay, $lte: endOfDay };
    }
    
    if (driverId) {
      rgbQuery.driverId = driverId;
    }
    
    const pendingRGB = await RGBTracking.find(rgbQuery)
      .populate('driverId', 'name phone')
      .populate('approvedBy', 'name')
      .sort({ date: -1 })
      .lean();
    
    return {
      pickLists: {
        count: pendingPickLists.length,
        items: pendingPickLists
      },
      rgbTracking: {
        count: pendingRGB.length,
        items: pendingRGB
      },
      totalPending: pendingPickLists.length + pendingRGB.length
    };
  } catch (error) {
    console.error('Error getting pending approvals:', error);
    throw error;
  }
};
