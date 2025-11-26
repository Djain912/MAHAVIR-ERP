import StockIn from '../models/StockIn.js';
import Product from '../models/Product.js';

/**
 * FIFO Stock Deduction for Counter Sale Orders
 * Called when order is approved to deduct stock
 */
export const deductStockForOrder = async (items) => {
  const deductionResults = [];

  for (const item of items) {
    const { productId, approvedQuantity } = item;

    if (approvedQuantity <= 0) {
      deductionResults.push({
        productId,
        success: false,
        message: 'Approved quantity is zero'
      });
      continue;
    }

    try {
      // Get available stock entries (FIFO - oldest first)
      const stockEntries = await StockIn.find({
        productId,
        remainingQuantity: { $gt: 0 }
      }).sort({ date: 1 });

      if (stockEntries.length === 0) {
        deductionResults.push({
          productId,
          success: false,
          message: 'No stock available'
        });
        continue;
      }

      // Calculate total available
      const totalAvailable = stockEntries.reduce(
        (sum, entry) => sum + entry.remainingQuantity,
        0
      );

      if (totalAvailable < approvedQuantity) {
        deductionResults.push({
          productId,
          success: false,
          message: `Insufficient stock. Available: ${totalAvailable}, Required: ${approvedQuantity}`
        });
        continue;
      }

      // Deduct using FIFO
      let remainingToDeduct = approvedQuantity;
      const deductedFrom = [];

      for (const stockEntry of stockEntries) {
        if (remainingToDeduct <= 0) break;

        const deductFromThis = Math.min(stockEntry.remainingQuantity, remainingToDeduct);

        stockEntry.remainingQuantity -= deductFromThis;
        await stockEntry.save();

        deductedFrom.push({
          stockInId: stockEntry._id,
          deducted: deductFromThis,
          remaining: stockEntry.remainingQuantity
        });

        remainingToDeduct -= deductFromThis;
      }

      deductionResults.push({
        productId,
        success: true,
        deductedQuantity: approvedQuantity,
        deductedFrom,
        message: `Successfully deducted ${approvedQuantity} units`
      });
    } catch (error) {
      deductionResults.push({
        productId,
        success: false,
        message: `Error: ${error.message}`
      });
    }
  }

  return deductionResults;
};

/**
 * Check if sufficient stock is available for an order
 */
export const validateStockAvailability = async (items) => {
  const validationResults = [];

  for (const item of items) {
    const { productId, requestedQuantity } = item;

    try {
      const product = await Product.findById(productId);
      if (!product) {
        validationResults.push({
          productId,
          valid: false,
          message: 'Product not found'
        });
        continue;
      }

      const availableStock = await StockIn.aggregate([
        {
          $match: {
            productId: product._id,
            remainingQuantity: { $gt: 0 }
          }
        },
        {
          $group: {
            _id: null,
            totalAvailable: { $sum: '$remainingQuantity' }
          }
        }
      ]);

      const totalAvailable = availableStock[0]?.totalAvailable || 0;

      validationResults.push({
        productId,
        productCode: product.code,
        productName: product.name,
        requestedQuantity,
        availableStock: totalAvailable,
        valid: totalAvailable >= requestedQuantity,
        message:
          totalAvailable >= requestedQuantity
            ? 'Stock available'
            : `Insufficient stock. Available: ${totalAvailable}, Requested: ${requestedQuantity}`
      });
    } catch (error) {
      validationResults.push({
        productId,
        valid: false,
        message: `Error: ${error.message}`
      });
    }
  }

  return validationResults;
};

/**
 * Get product with current stock information
 */
export const getProductWithStock = async (productId) => {
  try {
    const product = await Product.findById(productId);
    if (!product) {
      return null;
    }

    const stockData = await StockIn.aggregate([
      {
        $match: {
          productId: product._id,
          remainingQuantity: { $gt: 0 }
        }
      },
      {
        $group: {
          _id: null,
          totalAvailable: { $sum: '$remainingQuantity' },
          totalValue: { $sum: { $multiply: ['$remainingQuantity', '$pricePerUnit'] } }
        }
      }
    ]);

    return {
      ...product.toObject(),
      availableStock: stockData[0]?.totalAvailable || 0,
      stockValue: stockData[0]?.totalValue || 0
    };
  } catch (error) {
    console.error('Error getting product with stock:', error);
    return null;
  }
};

/**
 * Calculate order totals based on items
 */
export const calculateOrderTotals = (items) => {
  let subtotal = 0;
  let totalQuantity = 0;

  for (const item of items) {
    const itemAmount = item.approvedQuantity * item.price;
    subtotal += itemAmount;
    totalQuantity += item.approvedQuantity;
  }

  return {
    subtotal,
    totalQuantity,
    totalAmount: subtotal
  };
};

/**
 * Generate order number in format: CSO-YYYYMMDD-NNNN
 */
export const generateOrderNumber = async (CounterSaleOrder) => {
  const today = new Date();
  const dateStr = today.toISOString().split('T')[0].replace(/-/g, '');

  // Find the latest order number for today
  const latestOrder = await CounterSaleOrder.findOne({
    orderNumber: { $regex: `^CSO-${dateStr}` }
  }).sort({ orderNumber: -1 });

  let sequence = 1;
  if (latestOrder) {
    const lastSequence = parseInt(latestOrder.orderNumber.split('-')[2]);
    sequence = lastSequence + 1;
  }

  return `CSO-${dateStr}-${sequence.toString().padStart(4, '0')}`;
};
