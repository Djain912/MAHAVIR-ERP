/**
 * Driver Performance Service
 * Handles driver load vs sale performance reports
 */

import PickListExtracted from '../models/PickListExtracted.js';
import Sale from '../models/Sale.js';
import Driver from '../models/Driver.js';
import Wholesaler from '../models/Wholesaler.js';
import Retailer from '../models/Retailer.js';
import User from '../models/User.js';
import mongoose from 'mongoose';

/**
 * Get Driver Performance Report
 * Returns load vs sale data with fill rate calculations
 */
export const getDriverPerformanceReport = async (filters = {}) => {
  try {
    const { startDate, endDate, driverId, managerId } = filters;
    
    // Build query for PickListExtracted - ONLY show approved (finalized) picklists
    // Pending picklists are still in extraction/review phase and should not count
    const query = {
      approvalStatus: { $in: ['approved', 'Approved'] },
      active: true
    };
    
    // Date filter - use loadOutDate (camelCase as per schema)
    if (startDate || endDate) {
      query.loadOutDate = {};
      if (startDate) {
        query.loadOutDate.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.loadOutDate.$lte = end;
      }
    }
    
    // Driver filter - use assignedDriver field
    if (driverId) {
      query.assignedDriver = new mongoose.Types.ObjectId(driverId);
    }
    
    // Manager/Wholesaler filter - PickListExtracted doesn't have wholesalerId
    // We'll filter by route which often contains manager info
    
    console.log('[getDriverPerformanceReport] Query:', JSON.stringify(query));
    
    // Get all pick lists from PickListExtracted
    const pickLists = await PickListExtracted.find(query)
      .sort({ loadOutDate: -1 })
      .lean();
    
    console.log(`[getDriverPerformanceReport] Found ${pickLists.length} pick lists`);
    
    // Get driver details for assigned drivers
    const driverIds = [...new Set(pickLists.map(p => p.assignedDriver).filter(Boolean))];
    const drivers = await User.find({ _id: { $in: driverIds } }).select('name').lean();
    const driverMap = {};
    drivers.forEach(d => { driverMap[d._id.toString()] = d.name; });
    
    // Build performance report
    const performanceData = [];
    let totalLoadQty = 0;
    let totalCheckIn = 0;
    let totalSale = 0;
    let totalSaleValue = 0;
    
    for (const pickList of pickLists) {
      // Calculate load quantity from items (totalLoQty or sum of items)
      const loadQty = pickList.totalLoQty || pickList.items?.reduce((sum, item) => sum + (item.loQty || item.totLoadInQty || 0), 0) || 0;
      
      // Calculate sell quantity
      const sellQty = pickList.totalSellQty || pickList.items?.reduce((sum, item) => sum + (item.sellQty || 0), 0) || 0;
      
      // Calculate check-in (return = load - sell)
      const checkIn = loadQty - sellQty;
      
      // Calculate sale value from items (sellQty * MRP)
      let saleValue = 0;
      if (pickList.items) {
        saleValue = pickList.items.reduce((sum, item) => {
          return sum + ((item.sellQty || 0) * (item.mrp || 0));
        }, 0);
      }
      
      // Calculate fill rate
      const fillRate = loadQty > 0 ? ((sellQty / loadQty) * 100).toFixed(0) : 0;
      
      // Get driver name
      const driverName = pickList.assignedDriverName || 
                        (pickList.assignedDriver ? driverMap[pickList.assignedDriver.toString()] : null) ||
                        pickList.salesMan || '-';
      
      // Get manager from route (format is often "ManagerName - Route")
      const managerName = pickList.route || '-';
      
      performanceData.push({
        pickListId: pickList.loadoutNumber || pickList.pickListNumber || pickList._id.toString(),
        loadoutDate: pickList.loadOutDate,
        managerName: managerName,
        salesmanName: driverName,
        loadQty: loadQty.toFixed(2),
        checkIn: checkIn > 0 ? checkIn.toFixed(2) : '0.00',
        sale: sellQty.toFixed(2),
        fillRate: parseInt(fillRate),
        saleValue: saleValue.toFixed(2),
        driverId: pickList.assignedDriver,
        managerId: null
      });
      
      // Update totals
      totalLoadQty += loadQty;
      totalCheckIn += checkIn > 0 ? checkIn : 0;
      totalSale += sellQty;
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
 * Gets drivers from User model (role: Driver) as assignedDriver references User
 */
export const getAllDrivers = async () => {
  try {
    // Get drivers from User model
    const drivers = await User.find({ role: 'Driver', isActive: true })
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
 * Gets unique routes from PickListExtracted as they serve as manager identifiers
 */
export const getAllManagers = async () => {
  try {
    // Get unique routes from PickListExtracted
    const routes = await PickListExtracted.distinct('route', { active: true });
    
    // Format as manager objects
    const managers = routes.filter(r => r).map((route, index) => ({
      _id: route,
      shopName: route
    }));
    
    return {
      success: true,
      data: managers
    };
  } catch (error) {
    console.error('[getAllManagers] Error:', error);
    throw error;
  }
};

/**
 * Get picklist details with items grouped by category
 */
export const getPicklistDetails = async (picklistId) => {
  try {
    console.log('[getPicklistDetails] Fetching picklist:', picklistId);
    
    // Try to find by loadoutNumber first, then by pickListNumber, then by _id
    let pickList = await PickListExtracted.findOne({ loadoutNumber: picklistId }).lean();
    
    if (!pickList) {
      pickList = await PickListExtracted.findOne({ pickListNumber: picklistId }).lean();
    }
    
    if (!pickList && mongoose.Types.ObjectId.isValid(picklistId)) {
      pickList = await PickListExtracted.findById(picklistId).lean();
    }
    
    if (!pickList) {
      return {
        success: false,
        message: 'Picklist not found'
      };
    }
    
    // Group items by category
    const categoryGroups = {};
    let totalLoadQty = 0;
    let totalSellQty = 0;
    let totalReturnQty = 0;
    let totalValue = 0;
    
    for (const item of pickList.items || []) {
      const category = item.category1 || item.category2 || 'Other';
      
      if (!categoryGroups[category]) {
        categoryGroups[category] = {
          category,
          items: [],
          totalLoad: 0,
          totalSell: 0,
          totalReturn: 0,
          totalValue: 0
        };
      }
      
      const loadQty = item.loQty || item.totLoadInQty || 0;
      const sellQty = item.sellQty || 0;
      const returnQty = loadQty - sellQty;
      const itemValue = sellQty * (item.mrp || 0);
      
      categoryGroups[category].items.push({
        itemCode: item.itemCode,
        itemName: item.itemName,
        mrp: item.mrp || 0,
        loadQty,
        sellQty,
        returnQty: returnQty > 0 ? returnQty : 0,
        value: itemValue
      });
      
      categoryGroups[category].totalLoad += loadQty;
      categoryGroups[category].totalSell += sellQty;
      categoryGroups[category].totalReturn += returnQty > 0 ? returnQty : 0;
      categoryGroups[category].totalValue += itemValue;
      
      totalLoadQty += loadQty;
      totalSellQty += sellQty;
      totalReturnQty += returnQty > 0 ? returnQty : 0;
      totalValue += itemValue;
    }
    
    // Convert to array and sort by category
    const categories = Object.values(categoryGroups).sort((a, b) => 
      a.category.localeCompare(b.category)
    );
    
    // Sort items within each category by itemName
    categories.forEach(cat => {
      cat.items.sort((a, b) => a.itemName.localeCompare(b.itemName));
    });
    
    return {
      success: true,
      data: {
        picklistId: pickList.loadoutNumber || pickList.pickListNumber || pickList._id.toString(),
        loadoutDate: pickList.loadOutDate,
        salesmanName: pickList.assignedDriverName || pickList.salesMan || '-',
        managerName: pickList.route || '-',
        vehicleNo: pickList.vehicleNumber || '-',
        route: pickList.route || '-',
        categories,
        summary: {
          totalCategories: categories.length,
          totalItems: pickList.items?.length || 0,
          totalLoadQty,
          totalSellQty,
          totalReturnQty,
          totalValue,
          fillRate: totalLoadQty > 0 ? ((totalSellQty / totalLoadQty) * 100).toFixed(0) : 0
        }
      }
    };
  } catch (error) {
    console.error('[getPicklistDetails] Error:', error);
    throw error;
  }
};

export default {
  getDriverPerformanceReport,
  getAllDrivers,
  getAllManagers,
  getPicklistDetails
};
