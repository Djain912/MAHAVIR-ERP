/**
 * Analytics Service
 * Provides comprehensive analytics data from database
 */

import DriverDispatch from '../models/DriverDispatch.js';
import DriverDispatchItem from '../models/DriverDispatchItem.js';
import StockIn from '../models/StockIn.js';
import Product from '../models/Product.js';
import Driver from '../models/Driver.js';
import Attendance from '../models/Attendance.js';
import PickListExtracted from '../models/PickListExtracted.js';
import RGBTracking from '../models/RGBTracking.js';

/**
 * Get daily sales analytics
 */
export const getDailySalesAnalytics = async (date) => {
  const startDate = new Date(date);
  startDate.setHours(0, 0, 0, 0);
  
  const endDate = new Date(date);
  endDate.setHours(23, 59, 59, 999);

  // Get all dispatches for the day
  const dispatches = await DriverDispatch.find({
    date: { $gte: startDate, $lte: endDate }
  }).populate('driverId', 'name');

  // Calculate totals
  const totalSales = dispatches.reduce((sum, d) => sum + (d.totalCashValue || 0), 0);
  const totalStock = dispatches.reduce((sum, d) => sum + (d.totalStockValue || 0), 0);
  const dispatchCount = dispatches.length;
  const driversCount = new Set(dispatches.map(d => d.driverId?._id?.toString())).size;

  return {
    date: startDate,
    totalSales,
    totalStock,
    dispatchCount,
    driversCount,
    dispatches: dispatches.map(d => ({
      driver: d.driverId?.name || 'Unknown',
      cashValue: d.totalCashValue || 0,
      stockValue: d.totalStockValue || 0
    }))
  };
};

/**
 * Get driver-wise performance analytics
 */
export const getDriverPerformanceAnalytics = async (startDate, endDate) => {
  const start = new Date(startDate);
  start.setHours(0, 0, 0, 0);
  
  const end = new Date(endDate);
  end.setHours(23, 59, 59, 999);

  const dispatches = await DriverDispatch.aggregate([
    {
      $match: {
        date: { $gte: start, $lte: end }
      }
    },
    {
      $group: {
        _id: '$driverId',
        totalCash: { $sum: '$totalCashValue' },
        totalStock: { $sum: '$totalStockValue' },
        dispatchCount: { $sum: 1 }
      }
    },
    {
      $lookup: {
        from: 'drivers',
        localField: '_id',
        foreignField: '_id',
        as: 'driver'
      }
    },
    {
      $unwind: '$driver'
    },
    {
      $project: {
        driverId: '$_id',
        driverName: '$driver.name',
        phone: '$driver.phone',
        totalCash: 1,
        totalStock: 1,
        dispatchCount: 1,
        avgPerDispatch: { $divide: ['$totalCash', '$dispatchCount'] }
      }
    },
    {
      $sort: { totalCash: -1 }
    }
  ]);

  return dispatches;
};

/**
 * Get product-wise sales analytics
 */
export const getProductSalesAnalytics = async (startDate, endDate) => {
  const start = new Date(startDate);
  start.setHours(0, 0, 0, 0);
  
  const end = new Date(endDate);
  end.setHours(23, 59, 59, 999);

  // Get all dispatches in date range
  const dispatches = await DriverDispatch.find({
    date: { $gte: start, $lte: end }
  });

  const dispatchIds = dispatches.map(d => d._id);

  // Get all dispatch items
  const items = await DriverDispatchItem.aggregate([
    {
      $match: {
        dispatchId: { $in: dispatchIds }
      }
    },
    {
      $group: {
        _id: '$productId',
        totalQuantity: { $sum: '$quantity' },
        totalValue: { $sum: '$totalValue' }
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
        productName: '$product.brandFullName',
        brand: '$product.brand',
        ml: '$product.ml',
        totalQuantity: 1,
        totalValue: 1,
        avgPrice: { $divide: ['$totalValue', '$totalQuantity'] }
      }
    },
    {
      $sort: { totalValue: -1 }
    }
  ]);

  return items;
};

/**
 * Get inventory analytics
 */
export const getInventoryAnalytics = async () => {
  // Get all products with their stock levels
  const stockSummary = await StockIn.aggregate([
    {
      $match: { remainingQuantity: { $gt: 0 } }
    },
    {
      $group: {
        _id: '$productId',
        totalStock: { $sum: '$remainingQuantity' },
        totalValue: { $sum: { $multiply: ['$remainingQuantity', '$ratePerUnit'] } },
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
        productName: '$product.brandFullName',
        brand: '$product.brand',
        totalStock: 1,
        totalValue: 1,
        batches: 1
      }
    },
    {
      $sort: { totalValue: -1 }
    }
  ]);

  // Calculate totals
  const totalStockValue = stockSummary.reduce((sum, item) => sum + item.totalValue, 0);
  const totalProducts = stockSummary.length;
  const totalBatches = stockSummary.reduce((sum, item) => sum + item.batches, 0);

  // Low stock items (less than 5 units)
  const lowStock = stockSummary.filter(item => item.totalStock < 5);

  return {
    totalStockValue,
    totalProducts,
    totalBatches,
    lowStockCount: lowStock.length,
    stockSummary,
    lowStock
  };
};

/**
 * Get attendance analytics
 */
export const getAttendanceAnalytics = async (month, year) => {
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0, 23, 59, 59);

  const attendance = await Attendance.aggregate([
    {
      $match: {
        date: { $gte: startDate, $lte: endDate }
      }
    },
    {
      $group: {
        _id: '$employeeId',
        presentDays: {
          $sum: {
            $cond: [{ $eq: ['$status', 'Present'] }, 1, 0]
          }
        },
        absentDays: {
          $sum: {
            $cond: [{ $eq: ['$status', 'Absent'] }, 1, 0]
          }
        },
        halfDays: {
          $sum: {
            $cond: [{ $eq: ['$status', 'Half-Day'] }, 1, 0]
          }
        },
        totalShifts: { $sum: 1 },
        multiShiftDays: {
          $sum: {
            $cond: [{ $in: ['$shift', ['Shift-1', 'Shift-2']] }, 1, 0]
          }
        }
      }
    },
    {
      $lookup: {
        from: 'drivers',
        localField: '_id',
        foreignField: '_id',
        as: 'employee'
      }
    },
    {
      $unwind: '$employee'
    },
    {
      $project: {
        employeeId: '$_id',
        employeeName: '$employee.name',
        role: '$employee.role',
        presentDays: 1,
        absentDays: 1,
        halfDays: 1,
        totalShifts: 1,
        multiShiftDays: 1,
        attendanceRate: {
          $multiply: [
            { $divide: ['$presentDays', { $add: ['$presentDays', '$absentDays', '$halfDays'] }] },
            100
          ]
        }
      }
    },
    {
      $sort: { attendanceRate: -1 }
    }
  ]);

  // Calculate summary
  const totalEmployees = attendance.length;
  const avgAttendanceRate = attendance.reduce((sum, emp) => sum + emp.attendanceRate, 0) / totalEmployees;

  return {
    month,
    year,
    totalEmployees,
    avgAttendanceRate: avgAttendanceRate || 0,
    attendance
  };
};

/**
 * Get RGB (Empty Bottles) tracking analytics
 */
export const getRGBAnalytics = async (startDate, endDate) => {
  const start = new Date(startDate);
  start.setHours(0, 0, 0, 0);
  
  const end = new Date(endDate);
  end.setHours(23, 59, 59, 999);

  const rgbData = await RGBTracking.aggregate([
    {
      $match: {
        dispatchDate: { $gte: start, $lte: end }
      }
    },
    {
      $group: {
        _id: null,
        totalLoaded: { $sum: '$cratesLoaded' },
        totalReturned: { $sum: '$cratesReturned' },
        totalShort: { $sum: '$cratesShort' },
        totalPenalty: { $sum: '$penaltyAmount' }
      }
    }
  ]);

  const summary = rgbData[0] || {
    totalLoaded: 0,
    totalReturned: 0,
    totalShort: 0,
    totalPenalty: 0
  };

  // Driver-wise RGB data
  const driverRGB = await RGBTracking.aggregate([
    {
      $match: {
        dispatchDate: { $gte: start, $lte: end }
      }
    },
    {
      $lookup: {
        from: 'drivers',
        localField: 'driverId',
        foreignField: '_id',
        as: 'driver'
      }
    },
    {
      $unwind: '$driver'
    },
    {
      $group: {
        _id: '$driverId',
        driverName: { $first: '$driver.name' },
        totalLoaded: { $sum: '$cratesLoaded' },
        totalReturned: { $sum: '$cratesReturned' },
        totalShort: { $sum: '$cratesShort' },
        totalPenalty: { $sum: '$penaltyAmount' }
      }
    },
    {
      $project: {
        driverId: '$_id',
        driverName: 1,
        totalLoaded: 1,
        totalReturned: 1,
        totalShort: 1,
        totalPenalty: 1,
        returnRate: {
          $multiply: [
            { $divide: ['$totalReturned', '$totalLoaded'] },
            100
          ]
        }
      }
    },
    {
      $sort: { totalPenalty: -1 }
    }
  ]);

  return {
    summary,
    driverRGB
  };
};

/**
 * Get financial summary analytics
 */
export const getFinancialSummary = async (startDate, endDate) => {
  const start = new Date(startDate);
  start.setHours(0, 0, 0, 0);
  
  const end = new Date(endDate);
  end.setHours(23, 59, 59, 999);

  // Total Sales
  const salesData = await DriverDispatch.aggregate([
    {
      $match: {
        date: { $gte: start, $lte: end }
      }
    },
    {
      $group: {
        _id: null,
        totalSales: { $sum: '$totalCashValue' },
        totalDispatches: { $sum: 1 }
      }
    }
  ]);

  const sales = salesData[0] || { totalSales: 0, totalDispatches: 0 };

  // Total Stock Value
  const stockValue = await StockIn.aggregate([
    {
      $match: { remainingQuantity: { $gt: 0 } }
    },
    {
      $group: {
        _id: null,
        totalValue: { $sum: { $multiply: ['$remainingQuantity', '$ratePerUnit'] } }
      }
    }
  ]);

  const stock = stockValue[0] || { totalValue: 0 };

  // RGB Penalty
  const rgbPenalty = await RGBTracking.aggregate([
    {
      $match: {
        dispatchDate: { $gte: start, $lte: end }
      }
    },
    {
      $group: {
        _id: null,
        totalPenalty: { $sum: '$penaltyAmount' }
      }
    }
  ]);

  const rgb = rgbPenalty[0] || { totalPenalty: 0 };

  return {
    totalSales: sales.totalSales,
    totalDispatches: sales.totalDispatches,
    avgSalePerDispatch: sales.totalDispatches > 0 ? sales.totalSales / sales.totalDispatches : 0,
    currentStockValue: stock.totalValue,
    totalRGBPenalty: rgb.totalPenalty,
    netRevenue: sales.totalSales - rgb.totalPenalty
  };
};

/**
 * Get daily comparison analytics (today vs yesterday)
 */
export const getDailyComparison = async (date) => {
  const today = new Date(date);
  today.setHours(0, 0, 0, 0);
  
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const todayEnd = new Date(today);
  todayEnd.setHours(23, 59, 59, 999);

  const yesterdayEnd = new Date(yesterday);
  yesterdayEnd.setHours(23, 59, 59, 999);

  // Today's data
  const todayData = await DriverDispatch.aggregate([
    {
      $match: {
        date: { $gte: today, $lte: todayEnd }
      }
    },
    {
      $group: {
        _id: null,
        sales: { $sum: '$totalCashValue' },
        dispatches: { $sum: 1 }
      }
    }
  ]);

  // Yesterday's data
  const yesterdayData = await DriverDispatch.aggregate([
    {
      $match: {
        date: { $gte: yesterday, $lte: yesterdayEnd }
      }
    },
    {
      $group: {
        _id: null,
        sales: { $sum: '$totalCashValue' },
        dispatches: { $sum: 1 }
      }
    }
  ]);

  const todayStats = todayData[0] || { sales: 0, dispatches: 0 };
  const yesterdayStats = yesterdayData[0] || { sales: 0, dispatches: 0 };

  const salesChange = yesterdayStats.sales > 0 
    ? ((todayStats.sales - yesterdayStats.sales) / yesterdayStats.sales) * 100 
    : 0;

  const dispatchChange = yesterdayStats.dispatches > 0
    ? ((todayStats.dispatches - yesterdayStats.dispatches) / yesterdayStats.dispatches) * 100
    : 0;

  return {
    today: {
      sales: todayStats.sales,
      dispatches: todayStats.dispatches
    },
    yesterday: {
      sales: yesterdayStats.sales,
      dispatches: yesterdayStats.dispatches
    },
    change: {
      sales: salesChange,
      dispatches: dispatchChange
    }
  };
};

export default {
  getDailySalesAnalytics,
  getDriverPerformanceAnalytics,
  getProductSalesAnalytics,
  getInventoryAnalytics,
  getAttendanceAnalytics,
  getRGBAnalytics,
  getFinancialSummary,
  getDailyComparison
};
