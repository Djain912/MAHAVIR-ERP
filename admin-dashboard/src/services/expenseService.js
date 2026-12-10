/**
 * Expense Service
 * API calls for expense management
 */

import api from './api';

/**
 * Create new expense
 */
export const createExpense = async (expenseData) => {
  const response = await api.post('/expenses', expenseData);
  return response.data.data || response.data;
};

/**
 * Get all expenses with optional filters
 */
export const getAllExpenses = async (filters = {}) => {
  const params = new URLSearchParams();
  
  if (filters.startDate) params.append('startDate', filters.startDate);
  if (filters.endDate) params.append('endDate', filters.endDate);
  if (filters.category) params.append('category', filters.category);
  if (filters.status) params.append('status', filters.status);
  if (filters.createdBy) params.append('createdBy', filters.createdBy);
  if (filters.paymentMode) params.append('paymentMode', filters.paymentMode);
  if (filters.page) params.append('page', filters.page);
  if (filters.limit) params.append('limit', filters.limit);
  
  const response = await api.get(`/expenses?${params}`);
  return response.data.data || response.data;
};

/**
 * Get expense by ID
 */
export const getExpenseById = async (id) => {
  const response = await api.get(`/expenses/${id}`);
  return response.data.data || response.data;
};

/**
 * Update expense
 */
export const updateExpense = async (id, updateData, actionPassword) => {
  const response = await api.put(`/expenses/${id}`, { ...updateData, actionPassword });
  return response.data.data || response.data;
};

/**
 * Delete expense
 */
export const deleteExpense = async (id, actionPassword) => {
  const response = await api.delete(`/expenses/${id}`, { data: { actionPassword } });
  return response.data.data || response.data;
};

/**
 * Get daily expense summary
 */
export const getDailySummary = async (date = new Date().toISOString().split('T')[0]) => {
  const response = await api.get(`/expenses/summary/daily?date=${date}`);
  return response.data.data || response.data;
};

/**
 * Get monthly expense summary
 */
export const getMonthlySummary = async (month, year) => {
  const response = await api.get(`/expenses/summary/monthly?month=${month}&year=${year}`);
  return response.data.data || response.data;
};

/**
 * Approve expense
 */
export const approveExpense = async (id) => {
  const response = await api.put(`/expenses/${id}/approve`);
  return response.data.data || response.data;
};

/**
 * Reject expense
 */
export const rejectExpense = async (id, remarks) => {
  const response = await api.put(`/expenses/${id}/reject`, { remarks });
  return response.data.data || response.data;
};

/**
 * Get available denominations (total cash in drawer)
 * Returns collected, used, and available denominations for a specific date or all time
 * @param {string} date - Optional date in YYYY-MM-DD format for date-specific snapshot
 */
export const getAvailableDenominations = async (date = null, excludeExpenseId = null) => {
  let url = `/expenses/available-denominations`;
  if (date) {
    url += `?startDate=${date}&endDate=${date}`; // Query denominations for that specific date
  }
  if (excludeExpenseId) url += (date ? '&' : '?') + 'excludeExpenseId=' + encodeURIComponent(excludeExpenseId);
  const response = await api.get(url);
  return response.data.data || response.data;
};

export default {
  createExpense,
  getAllExpenses,
  getExpenseById,
  updateExpense,
  deleteExpense,
  getDailySummary,
  getMonthlySummary,
  approveExpense,
  rejectExpense,
  getAvailableDenominations
};
