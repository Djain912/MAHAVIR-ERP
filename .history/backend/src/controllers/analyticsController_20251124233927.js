/**
 * Analytics Controller
 * Handles all analytics API endpoints
 */

import analyticsService from '../services/analyticsService.js';

/**
 * Get comprehensive dashboard analytics
 */
export const getDashboardAnalytics = async (req, res) => {
  try {
    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);

    // Get all analytics data
    const [
      financial,
      inventory,
      dailyComparison,
      driverPerformance,
      attendance
    ] = await Promise.all([
      analyticsService.getFinancialSummary(startOfMonth, endOfMonth),
      analyticsService.getInventoryAnalytics(),
      analyticsService.getDailyComparison(today),
      analyticsService.getDriverPerformanceAnalytics(startOfMonth, endOfMonth),
      analyticsService.getAttendanceAnalytics(today.getMonth() + 1, today.getFullYear())
    ]);

    res.json({
      success: true,
      data: {
        financial,
        inventory,
        dailyComparison,
        topDrivers: driverPerformance.slice(0, 5),
        attendance: {
          avgRate: attendance.avgAttendanceRate,
          totalEmployees: attendance.totalEmployees
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching dashboard analytics',
      error: error.message
    });
  }
};

/**
 * Get daily sales analytics
 */
export const getDailySales = async (req, res) => {
  try {
    const { date } = req.query;
    const targetDate = date ? new Date(date) : new Date();

    const data = await analyticsService.getDailySalesAnalytics(targetDate);

    res.json({
      success: true,
      data
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching daily sales',
      error: error.message
    });
  }
};

/**
 * Get driver performance analytics
 */
export const getDriverPerformance = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    const start = startDate ? new Date(startDate) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const end = endDate ? new Date(endDate) : new Date();

    const data = await analyticsService.getDriverPerformanceAnalytics(start, end);

    res.json({
      success: true,
      data
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching driver performance',
      error: error.message
    });
  }
};

/**
 * Get product sales analytics
 */
export const getProductSales = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    const start = startDate ? new Date(startDate) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const end = endDate ? new Date(endDate) : new Date();

    const data = await analyticsService.getProductSalesAnalytics(start, end);

    res.json({
      success: true,
      data
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching product sales',
      error: error.message
    });
  }
};

/**
 * Get inventory analytics
 */
export const getInventoryAnalytics = async (req, res) => {
  try {
    const data = await analyticsService.getInventoryAnalytics();

    res.json({
      success: true,
      data
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching inventory analytics',
      error: error.message
    });
  }
};

/**
 * Get attendance analytics
 */
export const getAttendanceAnalytics = async (req, res) => {
  try {
    const { month, year } = req.query;
    
    const targetMonth = month ? parseInt(month) : new Date().getMonth() + 1;
    const targetYear = year ? parseInt(year) : new Date().getFullYear();

    const data = await analyticsService.getAttendanceAnalytics(targetMonth, targetYear);

    res.json({
      success: true,
      data
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching attendance analytics',
      error: error.message
    });
  }
};

/**
 * Get RGB tracking analytics
 */
export const getRGBAnalytics = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    const start = startDate ? new Date(startDate) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const end = endDate ? new Date(endDate) : new Date();

    const data = await analyticsService.getRGBAnalytics(start, end);

    res.json({
      success: true,
      data
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching RGB analytics',
      error: error.message
    });
  }
};

/**
 * Get financial summary
 */
export const getFinancialSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    const start = startDate ? new Date(startDate) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const end = endDate ? new Date(endDate) : new Date();

    const data = await analyticsService.getFinancialSummary(start, end);

    res.json({
      success: true,
      data
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching financial summary',
      error: error.message
    });
  }
};

export default {
  getDashboardAnalytics,
  getDailySales,
  getDriverPerformance,
  getProductSales,
  getInventoryAnalytics,
  getAttendanceAnalytics,
  getRGBAnalytics,
  getFinancialSummary
};
