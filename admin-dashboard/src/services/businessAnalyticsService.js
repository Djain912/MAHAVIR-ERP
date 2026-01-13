/**
 * Business Analytics Service
 * Comprehensive analytics API service for admin dashboard
 */

import api from './api';

/**
 * Get comprehensive business analytics
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<Object>} Complete analytics data
 */
export const getBusinessAnalytics = async (startDate, endDate) => {
  const response = await api.get('/business-analytics', {
    params: { startDate, endDate }
  });
  return response.data;
};

/**
 * Get quick stats for dashboard widgets
 * @returns {Promise<Object>} Today's quick stats
 */
export const getQuickStats = async () => {
  const response = await api.get('/business-analytics/quick-stats');
  return response.data;
};

/**
 * Export analytics data to Excel
 * @param {string} reportType - Type of report (collections|dispatches|counter-sales|expenses|cheques|credits)
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<Blob>} Excel file blob
 */
export const exportAnalytics = async (reportType, startDate, endDate) => {
  const response = await api.get('/business-analytics/export', {
    params: { reportType, startDate, endDate },
    responseType: 'blob'
  });
  
  // Create download link
  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${reportType}_report_${startDate}_to_${endDate}.xlsx`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
  
  return response.data;
};

/**
 * Date preset helpers
 */
export const getDatePresets = () => {
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().split('T')[0];
  
  const weekStart = new Date(today);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  const weekStartStr = weekStart.toISOString().split('T')[0];
  
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthStartStr = monthStart.toISOString().split('T')[0];
  
  const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
  const lastMonthStartStr = lastMonthStart.toISOString().split('T')[0];
  const lastMonthEndStr = lastMonthEnd.toISOString().split('T')[0];
  
  const quarterStart = new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1);
  const quarterStartStr = quarterStart.toISOString().split('T')[0];
  
  const yearStart = new Date(today.getFullYear(), 0, 1);
  const yearStartStr = yearStart.toISOString().split('T')[0];
  
  const last7Days = new Date(today);
  last7Days.setDate(last7Days.getDate() - 7);
  const last7DaysStr = last7Days.toISOString().split('T')[0];
  
  const last30Days = new Date(today);
  last30Days.setDate(last30Days.getDate() - 30);
  const last30DaysStr = last30Days.toISOString().split('T')[0];

  return {
    today: { label: 'Today', startDate: todayStr, endDate: todayStr },
    yesterday: { label: 'Yesterday', startDate: yesterdayStr, endDate: yesterdayStr },
    last7Days: { label: 'Last 7 Days', startDate: last7DaysStr, endDate: todayStr },
    thisWeek: { label: 'This Week', startDate: weekStartStr, endDate: todayStr },
    last30Days: { label: 'Last 30 Days', startDate: last30DaysStr, endDate: todayStr },
    thisMonth: { label: 'This Month', startDate: monthStartStr, endDate: todayStr },
    lastMonth: { label: 'Last Month', startDate: lastMonthStartStr, endDate: lastMonthEndStr },
    thisQuarter: { label: 'This Quarter', startDate: quarterStartStr, endDate: todayStr },
    thisYear: { label: 'This Year', startDate: yearStartStr, endDate: todayStr }
  };
};

/**
 * Format currency for display
 * @param {number} amount - Amount to format
 * @param {boolean} short - Use short format (K, L, Cr)
 * @returns {string} Formatted currency string
 */
export const formatCurrency = (amount, short = false) => {
  if (amount === null || amount === undefined) return '₹0';
  
  if (short) {
    if (Math.abs(amount) >= 10000000) {
      return `₹${(amount / 10000000).toFixed(2)}Cr`;
    }
    if (Math.abs(amount) >= 100000) {
      return `₹${(amount / 100000).toFixed(2)}L`;
    }
    if (Math.abs(amount) >= 1000) {
      return `₹${(amount / 1000).toFixed(1)}K`;
    }
  }
  
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(amount);
};

/**
 * Format percentage for display
 * @param {number} value - Percentage value
 * @param {number} decimals - Number of decimal places
 * @returns {string} Formatted percentage string
 */
export const formatPercentage = (value, decimals = 1) => {
  if (value === null || value === undefined || isNaN(value)) return '0%';
  return `${Number(value).toFixed(decimals)}%`;
};

/**
 * Format number for display
 * @param {number} num - Number to format
 * @param {boolean} short - Use short format (K, M)
 * @returns {string} Formatted number string
 */
export const formatNumber = (num, short = false) => {
  if (num === null || num === undefined) return '0';
  
  if (short) {
    if (Math.abs(num) >= 1000000) {
      return `${(num / 1000000).toFixed(1)}M`;
    }
    if (Math.abs(num) >= 1000) {
      return `${(num / 1000).toFixed(1)}K`;
    }
  }
  
  return new Intl.NumberFormat('en-IN').format(num);
};

/**
 * Calculate growth percentage
 * @param {number} current - Current value
 * @param {number} previous - Previous value
 * @returns {number} Growth percentage
 */
export const calculateGrowth = (current, previous) => {
  if (!previous || previous === 0) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
};

export default {
  getBusinessAnalytics,
  getQuickStats,
  exportAnalytics,
  getDatePresets,
  formatCurrency,
  formatPercentage,
  formatNumber,
  calculateGrowth
};
