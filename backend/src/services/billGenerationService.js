/**
 * Bill Generation Service
 * Handles bill generation for wholesaler dispatches
 */

import DriverDispatch from '../models/DriverDispatch.js';
import Wholesaler from '../models/Wholesaler.js';

/**
 * Get wholesaler dispatches for bill generation
 */
export const getWholesalerDispatches = async (wholesalerId, startDate, endDate) => {
  try {
    const query = {
      'items.itemType': 'Wholesale'
    };

    if (startDate && endDate) {
      query.dispatchDate = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    } else if (startDate) {
      query.dispatchDate = {
        $gte: new Date(startDate)
      };
    }

    // Get all dispatches with wholesale items
    const dispatches = await DriverDispatch.find(query)
      .populate('driverId', 'name phone')
      .populate('items.productId', 'name code category')
      .sort({ dispatchDate: -1 })
      .lean();

    // Filter and group by wholesaler if specified
    let result = dispatches;
    
    if (wholesalerId) {
      // Filter to only include wholesale items for specific wholesaler
      result = dispatches.map(dispatch => ({
        ...dispatch,
        items: dispatch.items.filter(item => 
          item.itemType === 'Wholesale' && 
          item.wholesalerId && 
          item.wholesalerId.toString() === wholesalerId
        )
      })).filter(dispatch => dispatch.items.length > 0);
    } else {
      // Just filter to wholesale items
      result = dispatches.map(dispatch => ({
        ...dispatch,
        items: dispatch.items.filter(item => item.itemType === 'Wholesale')
      })).filter(dispatch => dispatch.items.length > 0);
    }

    return result;
  } catch (error) {
    throw error;
  }
};

/**
 * Generate bill data for a specific wholesaler
 */
export const generateWholesalerBill = async (wholesalerId, startDate, endDate) => {
  try {
    // Get wholesaler details
    const wholesaler = await Wholesaler.findById(wholesalerId);
    if (!wholesaler) {
      throw new Error('Wholesaler not found');
    }

    // Get dispatches
    const dispatches = await getWholesalerDispatches(wholesalerId, startDate, endDate);

    // Calculate totals
    let totalQuantity = 0;
    let totalAmount = 0;
    const items = [];

    dispatches.forEach(dispatch => {
      dispatch.items.forEach(item => {
        totalQuantity += item.quantity || 0;
        totalAmount += (item.quantity || 0) * (item.productId?.price || 0);
        
        items.push({
          dispatchDate: dispatch.dispatchDate,
          dispatchNumber: dispatch.dispatchNumber,
          productName: item.productId?.name || 'Unknown',
          productCode: item.productId?.code || 'N/A',
          category: item.productId?.category || 'N/A',
          quantity: item.quantity,
          price: item.productId?.price || 0,
          amount: (item.quantity || 0) * (item.productId?.price || 0)
        });
      });
    });

    return {
      wholesaler: {
        id: wholesaler._id,
        name: wholesaler.name,
        businessName: wholesaler.businessName,
        phone: wholesaler.phone,
        email: wholesaler.email,
        address: wholesaler.address,
        city: wholesaler.city,
        state: wholesaler.state,
        pincode: wholesaler.pincode,
        gstNumber: wholesaler.gstNumber
      },
      billPeriod: {
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null
      },
      items,
      summary: {
        totalDispatches: dispatches.length,
        totalItems: items.length,
        totalQuantity,
        totalAmount,
        cgst: totalAmount * 0.09, // 9% CGST
        sgst: totalAmount * 0.09, // 9% SGST
        grandTotal: totalAmount * 1.18 // Including 18% GST
      },
      generatedAt: new Date()
    };
  } catch (error) {
    throw error;
  }
};

/**
 * Get all wholesalers with their dispatch summary
 */
export const getWholesalersWithDispatchSummary = async (startDate, endDate) => {
  try {
    const wholesalers = await Wholesaler.find({ active: true }).lean();
    
    const wholesalersWithSummary = await Promise.all(
      wholesalers.map(async (wholesaler) => {
        const dispatches = await getWholesalerDispatches(
          wholesaler._id.toString(),
          startDate,
          endDate
        );

        let totalQuantity = 0;
        let totalAmount = 0;

        dispatches.forEach(dispatch => {
          dispatch.items.forEach(item => {
            totalQuantity += item.quantity || 0;
            totalAmount += (item.quantity || 0) * (item.productId?.price || 0);
          });
        });

        return {
          ...wholesaler,
          dispatchSummary: {
            totalDispatches: dispatches.length,
            totalQuantity,
            totalAmount: totalAmount * 1.18 // Including GST
          }
        };
      })
    );

    return wholesalersWithSummary;
  } catch (error) {
    throw error;
  }
};
