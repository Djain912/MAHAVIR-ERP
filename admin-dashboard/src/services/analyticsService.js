/**
 * Analytics Service
 * API calls for business analytics and reports
 */

import api from './api';

/**
 * Get comprehensive dashboard analytics
 */
export const getDashboardAnalytics = async () => {
  const response = await api.get('/analytics/dashboard');
  return response.data;
};

/**
 * Get daily sales analytics
 */
export const getDailySales = async (date) => {
  const response = await api.get('/analytics/daily-sales', {
    params: { date }
  });
  return response.data;
};

/**
 * Get driver performance analytics
 */
export const getDriverPerformance = async (startDate, endDate) => {
  const response = await api.get('/analytics/driver-performance', {
    params: { startDate, endDate }
  });
  return response.data;
};

/**
 * Get product sales analytics
 */
export const getProductSales = async (startDate, endDate) => {
  const response = await api.get('/analytics/product-sales', {
    params: { startDate, endDate }
  });
  return response.data;
};

/**
 * Get inventory analytics
 */
export const getInventoryAnalytics = async () => {
  const response = await api.get('/analytics/inventory');
  return response.data;
};

/**
 * Get attendance analytics
 */
export const getAttendanceAnalytics = async (month, year) => {
  const response = await api.get('/analytics/attendance', {
    params: { month, year }
  });
  return response.data;
};

/**
 * Get RGB tracking analytics
 */
export const getRGBAnalytics = async (startDate, endDate) => {
  const response = await api.get('/analytics/rgb', {
    params: { startDate, endDate }
  });
  return response.data;
};

/**
 * Get financial summary
 */
export const getFinancialSummary = async (startDate, endDate) => {
  const response = await api.get('/analytics/financial', {
    params: { startDate, endDate }
  });
  return response.data;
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
