/**
 * Driver Performance Service
 * Handles driver load vs sale performance reports
 */

import PickListExtracted from '../models/PickListExtracted.js';
import Sale from '../models/Sale.js';
import Driver from '../models/Driver.js';
import CounterSaleOrder from '../models/CounterSaleOrder.js';
import CounterSale from '../models/CounterSale.js';
import Wholesaler from '../models/Wholesaler.js';
import Retailer from '../models/Retailer.js';
import mongoose from 'mongoose';

const escapeRegex = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const getDayKey = (dateValue) => {
  if (!dateValue) return '';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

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
    
    // Driver filter - support both assignedDriver ObjectId and legacy name fields.
    if (driverId) {
      if (mongoose.Types.ObjectId.isValid(driverId)) {
        const driverObjectId = new mongoose.Types.ObjectId(driverId);
        const selectedDriver = await Driver.findById(driverObjectId).select('name').lean();

        if (selectedDriver?.name) {
          const safeName = escapeRegex(selectedDriver.name.trim());
          query.$or = [
            { assignedDriver: driverObjectId },
            { assignedDriverName: { $regex: `^${safeName}$`, $options: 'i' } },
            { salesMan: { $regex: `^${safeName}$`, $options: 'i' } }
          ];
        } else {
          query.assignedDriver = driverObjectId;
        }
      } else {
        const safeName = escapeRegex(driverId.trim());
        query.$or = [
          { assignedDriverName: { $regex: `^${safeName}$`, $options: 'i' } },
          { salesMan: { $regex: `^${safeName}$`, $options: 'i' } }
        ];
      }
    }
    
    // Manager filter - route values are shown in dropdown.
    if (managerId) {
      const safeRoute = escapeRegex(managerId.trim());
      query.route = { $regex: `^${safeRoute}$`, $options: 'i' };
    }
    
    console.log('[getDriverPerformanceReport] Query:', JSON.stringify(query));
    
    // Get all pick lists from PickListExtracted
    const pickLists = await PickListExtracted.find(query)
      .sort({ loadOutDate: -1 })
      .lean();
    
    console.log(`[getDriverPerformanceReport] Found ${pickLists.length} pick lists`);
    
    // Get driver details for assigned drivers
    const driverIds = [...new Set(pickLists.map(p => p.assignedDriver).filter(Boolean))];
    const drivers = await Driver.find({ _id: { $in: driverIds } }).select('name').lean();
    const driverMap = {};
    drivers.forEach(d => { driverMap[d._id.toString()] = d.name; });

    // Build counter-sale qty map by day + driver for CS ITEM column.
    const counterSaleQtyMap = new Map();
    if (pickLists.length > 0) {
      const loadoutDates = pickLists
        .map(p => p.loadOutDate)
        .filter(Boolean)
        .map(d => new Date(d).getTime())
        .filter(t => !Number.isNaN(t));

      if (loadoutDates.length > 0) {
        const minDate = new Date(Math.min(...loadoutDates));
        minDate.setHours(0, 0, 0, 0);

        const maxDate = new Date(Math.max(...loadoutDates));
        maxDate.setHours(23, 59, 59, 999);

        const counterSaleOrders = await CounterSaleOrder.find({
          status: 'Approved',
          $or: [
            { approvedAt: { $gte: minDate, $lte: maxDate } },
            {
              approvedAt: null,
              createdAt: { $gte: minDate, $lte: maxDate }
            }
          ]
        })
          .select('approvedAt createdAt assignedDriver assignedDriverName items')
          .lean();

        for (const order of counterSaleOrders) {
          const dayKey = getDayKey(order.approvedAt || order.createdAt);
          if (!dayKey) continue;

          const qty = (order.items || []).reduce((sum, item) => {
            return sum + (parseFloat(item.quantity) || 0);
          }, 0);
          if (qty <= 0) continue;

          const keys = [];
          if (order.assignedDriver) {
            keys.push(`${dayKey}|id:${order.assignedDriver.toString()}`);
          }
          const assignedName = (order.assignedDriverName || '').trim().toLowerCase();
          if (assignedName) {
            keys.push(`${dayKey}|name:${assignedName}`);
          }

          for (const key of keys) {
            counterSaleQtyMap.set(key, (counterSaleQtyMap.get(key) || 0) + qty);
          }
        }

        // Also include legacy/current CounterSale entries recorded directly by driver.
        const counterSales = await CounterSale.find({
          date: { $gte: minDate, $lte: maxDate }
        })
          .select('date recordedBy items')
          .lean();

        const counterSaleDriverIds = [
          ...new Set(
            counterSales
              .map(s => s.recordedBy)
              .filter(Boolean)
              .map(id => id.toString())
          )
        ];

        const counterSaleDrivers = counterSaleDriverIds.length > 0
          ? await Driver.find({ _id: { $in: counterSaleDriverIds } }).select('name').lean()
          : [];

        const counterSaleDriverNameMap = {};
        counterSaleDrivers.forEach(d => {
          counterSaleDriverNameMap[d._id.toString()] = (d.name || '').trim().toLowerCase();
        });

        for (const sale of counterSales) {
          const dayKey = getDayKey(sale.date);
          if (!dayKey) continue;

          const qty = (sale.items || []).reduce((sum, item) => {
            return sum + (parseFloat(item.quantity) || 0);
          }, 0);
          if (qty <= 0) continue;

          const recordedById = sale.recordedBy ? sale.recordedBy.toString() : '';
          if (recordedById) {
            const idKey = `${dayKey}|id:${recordedById}`;
            counterSaleQtyMap.set(idKey, (counterSaleQtyMap.get(idKey) || 0) + qty);

            const driverName = counterSaleDriverNameMap[recordedById];
            if (driverName) {
              const nameKey = `${dayKey}|name:${driverName}`;
              counterSaleQtyMap.set(nameKey, (counterSaleQtyMap.get(nameKey) || 0) + qty);
            }
          }
        }
      }
    }
    
    // Build performance report
    const performanceData = [];
    let totalLoadQty = 0;
    let totalCheckIn = 0;
    let totalSale = 0;
    let totalCsItem = 0;
    let totalSaleValue = 0;
    
    for (const pickList of pickLists) {
      // USE DATABASE TOTALS - Already calculated and stored correctly
      const loadQty = parseFloat(pickList.totalLoQty) || 0;
      const sellQty = parseFloat(pickList.totalSellQty) || 0;
      
      // Calculate sale value from totalCollected or calculate from items
      let saleValue = parseFloat(pickList.totalCollected) || 0;
      
      // If totalCollected is 0, calculate from items
      if (saleValue === 0 && pickList.items && pickList.items.length > 0) {
        saleValue = pickList.items.reduce((sum, item) => {
          return sum + ((parseFloat(item.sellQty) || 0) * (parseFloat(item.mrp) || 0));
        }, 0);
      }
      
      // Calculate check-in (return = load - sell)
      const checkIn = loadQty - sellQty;
      
      // Calculate fill rate
      const fillRate = loadQty > 0 ? ((sellQty / loadQty) * 100).toFixed(0) : 0;
      
      // Get driver name
      const driverName = pickList.assignedDriverName || 
                        (pickList.assignedDriver ? driverMap[pickList.assignedDriver.toString()] : null) ||
                        pickList.salesMan || '-';
      
      // Get manager from route (format is often "ManagerName - Route")
      const managerName = pickList.route || '-';

      const dayKey = getDayKey(pickList.loadOutDate);
      const driverIdKey = pickList.assignedDriver ? `${dayKey}|id:${pickList.assignedDriver.toString()}` : '';
      const driverNameKey = driverName && driverName !== '-' ? `${dayKey}|name:${driverName.trim().toLowerCase()}` : '';
      const csItemQty = driverIdKey
        ? (counterSaleQtyMap.get(driverIdKey) || 0)
        : (driverNameKey ? (counterSaleQtyMap.get(driverNameKey) || 0) : 0);
      
      performanceData.push({
        pickListId: pickList.loadoutNumber || pickList.pickListNumber || pickList._id.toString(),
        loadoutDate: pickList.loadOutDate,
        managerName: managerName,
        salesmanName: driverName,
        loadQty: loadQty.toFixed(2),
        checkIn: checkIn > 0 ? checkIn.toFixed(2) : '0.00',
        sale: sellQty.toFixed(2),
        fillRate: parseInt(fillRate),
        csItem: csItemQty.toFixed(2),
        saleValue: saleValue.toFixed(2),
        driverId: pickList.assignedDriver,
        managerId: null
      });
      
      // Update totals
      totalLoadQty += loadQty;
      totalCheckIn += checkIn > 0 ? checkIn : 0;
      totalSale += sellQty;
      totalCsItem += csItemQty;
      totalSaleValue += saleValue;
    }
    
    // Calculate average fill rate
    const avgFillRate = totalLoadQty > 0 ? ((totalSale / totalLoadQty) * 100).toFixed(0) : 0;
    
    const summary = {
      totalLoadQty: totalLoadQty.toFixed(2),
      totalCheckIn: totalCheckIn.toFixed(2),
      totalSale: totalSale.toFixed(2),
      totalCsItem: totalCsItem.toFixed(2),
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
 * Merges names from Driver master and approved picklists (legacy-safe)
 */
export const getAllDrivers = async () => {
  try {
    // Get drivers from Driver master with loose role matching for legacy data.
    let drivers = await Driver.find({ role: { $regex: '^driver$', $options: 'i' } })
      .select('name')
      .sort({ name: 1 })
      .lean();

    // Fallback for any legacy rows with non-standard role casing/values.
    if (drivers.length === 0) {
      drivers = await Driver.find({})
        .select('name')
        .sort({ name: 1 })
        .lean();
    }

    // Collect names from all picklists (no approval/active constraints) so dropdown
    // is always populated even when status flags are inconsistent in old data.
    const picklistNameDocs = await PickListExtracted.find({
      $or: [
        { assignedDriverName: { $exists: true, $ne: null } },
        { salesMan: { $exists: true, $ne: null } }
      ]
    })
      .select('assignedDriverName salesMan')
      .lean();

    const driverNameMap = new Map();

    for (const driver of drivers) {
      if (!driver?.name) continue;
      const cleanName = driver.name.trim();
      if (!cleanName) continue;
      driverNameMap.set(cleanName.toLowerCase(), {
        _id: driver._id.toString(),
        name: cleanName
      });
    }

    for (const doc of picklistNameDocs) {
      const candidateNames = [doc.assignedDriverName, doc.salesMan];
      for (const rawName of candidateNames) {
        const cleanName = (rawName || '').trim();
        if (!cleanName) continue;
        const key = cleanName.toLowerCase();
        if (!driverNameMap.has(key)) {
          // Use name as value for legacy entries that don't have mapped Driver _id.
          driverNameMap.set(key, {
            _id: cleanName,
            name: cleanName
          });
        }
      }
    }

    const mergedDrivers = Array.from(driverNameMap.values())
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      success: true,
      data: mergedDrivers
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
    // Get unique routes from all picklists to avoid empty dropdown due to strict flags.
    const routes = await PickListExtracted.distinct('route');
    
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
    
    // USE DATABASE TOTALS for summary (already correct)
    const totalLoadQty = parseFloat(pickList.totalLoQty) || 0;
    const totalSellQty = parseFloat(pickList.totalSellQty) || 0;
    const totalReturnQty = totalLoadQty - totalSellQty;
    
    // Calculate total value from totalCollected or items
    let totalValue = parseFloat(pickList.totalCollected) || 0;
    
    // Build category breakdown from items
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
      
      // Use database values directly
      const loadQty = parseFloat(item.loQty) || 0;
      const sellQty = parseFloat(item.sellQty) || 0;
      const returnQty = loadQty - sellQty;
      const itemValue = sellQty * (parseFloat(item.mrp) || 0);
      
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
    }
    
    // If totalValue wasn't in database, calculate it from items
    if (totalValue === 0) {
      totalValue = Object.values(categoryGroups).reduce((sum, cat) => sum + cat.totalValue, 0);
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
