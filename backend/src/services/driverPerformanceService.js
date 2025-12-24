/**
 * Driver Performance Service
 * Handles driver load vs sale performance reports
 */

import PickList from '../models/PickList.js';
import Sale from '../models/Sale.js';
import Driver from '../models/Driver.js';
import Wholesaler from '../models/Wholesaler.js';
import Retailer from '../models/Retailer.js';
import mongoose from 'mongoose';

/**
 * Get Driver Performance Report
 * Returns load vs sale data with fill rate calculations
 */
export const getDriverPerformanceReport = async (filters = {}) => {
  try {
    const { startDate, endDate, driverId, managerId } = filters;
    
    // Build query for PickLists
    const query = {
      status: { $in: ['Loaded', 'Finalized', 'Completed'] }
    };
    
    // Date filter
    if (startDate || endDate) {
      query.loadoutDate = {};
      if (startDate) {
        query.loadoutDate.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.loadoutDate.$lte = end;
      }
    }
    
    // Driver filter
    if (driverId) {
      query.driverId = new mongoose.Types.ObjectId(driverId);
    }
    
    // Manager/Wholesaler filter
    if (managerId) {
      query.wholesalerId = new mongoose.Types.ObjectId(managerId);
    }
    
    console.log('[getDriverPerformanceReport] Query:', JSON.stringify(query));
    
    // Get all pick lists
    const pickLists = await PickList.find(query)
      .populate('driverId', 'name')
      .populate('wholesalerId', 'shopName companyName')
      .sort({ loadoutDate: -1 })
      .lean();
    
    console.log(`[getDriverPerformanceReport] Found ${pickLists.length} pick lists`);
    
    // Build performance report
    const performanceData = [];
    let totalLoadQty = 0;
    let totalCheckIn = 0;
    let totalSale = 0;
    let totalSaleValue = 0;
    
    for (const pickList of pickLists) {
      // Calculate load quantity (from items)
      const loadQty = pickList.items?.reduce((sum, item) => sum + (item.quantity || 0), 0) || 0;
      
      // Get sales for this pick list
      const sales = await Sale.find({ 
        pickListId: pickList._id,
        invoiceStatus: { $in: ['Completed', 'Paid', 'Pending', 'Partial'] }
      }).lean();
      
      // Calculate check-in (returns/unsold items)
      const checkIn = pickList.returnedItems?.reduce((sum, item) => sum + (item.quantity || 0), 0) || 0;
      
      // Calculate total sale quantity
      const saleQty = sales.reduce((sum, sale) => {
        return sum + (sale.items?.reduce((itemSum, item) => itemSum + (item.quantity || 0), 0) || 0);
      }, 0);
      
      // Calculate sale value
      const saleValue = sales.reduce((sum, sale) => sum + (sale.grandTotal || sale.totalAmount || 0), 0);
      
      // Calculate fill rate
      const fillRate = loadQty > 0 ? ((saleQty / loadQty) * 100).toFixed(0) : 0;
      
      performanceData.push({
        pickListId: pickList.pickListId || pickList._id.toString(),
        loadoutDate: pickList.loadoutDate,
        managerName: pickList.wholesalerId?.shopName || pickList.wholesalerId?.companyName || '-',
        salesmanName: pickList.driverId?.name || '-',
        loadQty: loadQty.toFixed(2),
        checkIn: checkIn.toFixed(2),
        sale: saleQty.toFixed(2),
        fillRate: parseInt(fillRate),
        saleValue: saleValue.toFixed(2),
        driverId: pickList.driverId?._id,
        managerId: pickList.wholesalerId?._id
      });
      
      // Update totals
      totalLoadQty += loadQty;
      totalCheckIn += checkIn;
      totalSale += saleQty;
      totalSaleValue += saleValue;
    }
    
    // Calculate average fill rate
    const avgFillRate = totalLoadQty > 0 ? ((totalSale / totalLoadQty) * 100).toFixed(0) : 0;
    
    const summary = {
      totalLoadQty: totalLoadQty.toFixed(2),
      totalCheckIn: totalCheckIn.toFixed(2),
      totalSale: totalSale.toFixed(2),
      totalSaleValue: totalSaleValue.toFixed(2),
      avgFillRate: parseInt(avgFillRate),
      totalRecords: performanceData.length
    };
    
    console.log('[getDriverPerformanceReport] Summary:', summary);
    
    return {
      success: true,
      data: {
        performance: performanceData,
        summary
      }
    };
  } catch (error) {
    console.error('[getDriverPerformanceReport] Error:', error);
    throw error;
  }
};

/**
 * Get all drivers for filter dropdown
 */
export const getAllDrivers = async () => {
  try {
    const drivers = await Driver.find({ status: 'Active' })
      .select('name')
      .sort({ name: 1 })
      .lean();
    
    return {
      success: true,
      data: drivers
    };
  } catch (error) {
    console.error('[getAllDrivers] Error:', error);
    throw error;
  }
};

/**
 * Get all managers/wholesalers for filter dropdown
 */
export const getAllManagers = async () => {
  try {
    const wholesalers = await Wholesaler.find()
      .select('shopName companyName')
      .sort({ shopName: 1 })
      .lean();
    
    return {
      success: true,
      data: wholesalers
    };
  } catch (error) {
    console.error('[getAllManagers] Error:', error);
    throw error;
  }
};

export default {
  getDriverPerformanceReport,
  getAllDrivers,
  getAllManagers
};
