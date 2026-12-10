/**
 * Counter Sale Service
 * API calls for counter sale management
 */

import api from './api';

/**
 * Create new counter sale
 */
export const createCounterSale = async (saleData) => {
  const response = await api.post('/counter-sales', saleData);
  return response.data.data || response.data;
};

/**
 * Get counter sale orders (from counter-sale-app)
 */
export const getCounterSaleOrders = async (filters = {}) => {
  const params = new URLSearchParams();
  
  if (filters.status) params.append('status', filters.status);
  if (filters.paymentStatus) params.append('paymentStatus', filters.paymentStatus);
  if (filters.whoCreated) params.append('whoCreated', filters.whoCreated);
  if (filters.startDate) params.append('startDate', filters.startDate);
  if (filters.endDate) params.append('endDate', filters.endDate);
  if (filters.search) params.append('search', filters.search);
  if (filters.page) params.append('page', filters.page);
  if (filters.limit) params.append('limit', filters.limit);
  
  const response = await api.get(`/counter-sale/admin/orders?${params}`);
  return response.data;
};

/**
 * Get counter sale order by ID
 */
export const getCounterSaleOrderById = async (id) => {
  const response = await api.get(`/counter-sale/admin/orders/${id}`);
  return response.data;
};

/**
 * Approve counter sale order
 */
export const approveCounterSaleOrder = async (id, data) => {
  const response = await api.post(`/counter-sale/admin/orders/${id}/approve`, data);
  return response.data;
};

/**
 * Update counter sale order items
 */
export const updateCounterSaleOrderItems = async (id, data, actionPassword) => {
  const response = await api.put(`/counter-sale/admin/orders/${id}/items`, { ...data, actionPassword });
  return response.data;
};

/**
 * Mark counter sale order as paid
 */
export const markOrderPaid = async (id, paymentData) => {
  const response = await api.post(`/counter-sale/admin/orders/${id}/payment`, paymentData);
  return response.data;
};

/**
 * Get all counter sales with optional filters
 */
export const getAllCounterSales = async (filters = {}) => {
  const params = new URLSearchParams();
  
  if (filters.startDate) params.append('startDate', filters.startDate);
  if (filters.endDate) params.append('endDate', filters.endDate);
  if (filters.customerType) params.append('customerType', filters.customerType);
  if (filters.saleNumber) params.append('saleNumber', filters.saleNumber);
  
  const response = await api.get(`/counter-sales?${params}`);
  return response.data.data || response.data;
};

/**
 * Get counter sale by ID
 */
export const getCounterSaleById = async (id) => {
  const response = await api.get(`/counter-sales/${id}`);
  return response.data.data || response.data;
};

/**
 * Update counter sale
 */
export const updateCounterSale = async (id, updateData, actionPassword) => {
  const response = await api.put(`/counter-sales/${id}`, { ...updateData, actionPassword });
  return response.data.data || response.data;
};

/**
 * Delete counter sale
 */
export const deleteCounterSale = async (id, actionPassword) => {
  const response = await api.delete(`/counter-sales/${id}`, { data: { actionPassword } });
  return response.data.data || response.data;
};

/**
 * Get daily counter sale summary
 */
export const getDailySummary = async (date = new Date().toISOString().split('T')[0]) => {
  const response = await api.get(`/counter-sales/summary/daily?date=${date}`);
  return response.data.data || response.data;
};

/**
 * Get available products for counter sale
 */
export const getAvailableProducts = async () => {
  const response = await api.get('/counter-sales/products');
  return response.data.products || response.data.data || response.data;
};

/**
 * Open bill PDF for counter sale order in a new tab
 */
export const downloadOrderBillPdf = async (id) => {
  const response = await api.get(`/counter-sale/admin/orders/${id}/bill`, {
    responseType: 'blob'
  });
  
  // Open PDF in a new tab so user can view/download/print as they choose
  const blob = new Blob([response.data], { type: 'application/pdf' });
  const url = window.URL.createObjectURL(blob);
  window.open(url, '_blank');
  // Revoke after a delay to allow the new tab to fully load the PDF
  setTimeout(() => window.URL.revokeObjectURL(url), 30000);
  
  return true;
};

/**
 * Regenerate bill PDF for counter sale order
 */
export const regenerateOrderBillPdf = async (id, companyName = 'MAHAVIR ENTERPRISE') => {
  const response = await api.post(`/counter-sale/admin/orders/${id}/regenerate-bill`, { companyName });
  return response.data;
};

/**
 * Delete a counter sale ORDER (with stock restore + credit reversal)
 * Only allowed when no payment and no bill cancellation
 */
export const deleteCounterSaleOrder = async (id, reason = '', actionPassword) => {
  const response = await api.delete(`/counter-sale/admin/orders/${id}/delete`, { data: { reason, actionPassword } });
  return response.data;
};

export default {
  createCounterSale,
  getAllCounterSales,
  getCounterSaleById,
  updateCounterSale,
  deleteCounterSale,
  getDailySummary,
  getAvailableProducts,
  getCounterSaleOrders,
  getCounterSaleOrderById,
  approveCounterSaleOrder,
  updateCounterSaleOrderItems,
  markOrderPaid,
  downloadOrderBillPdf,
  regenerateOrderBillPdf,
  deleteCounterSaleOrder
};
