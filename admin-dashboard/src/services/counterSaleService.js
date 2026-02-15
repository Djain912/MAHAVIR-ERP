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
export const updateCounterSale = async (id, updateData) => {
  const response = await api.put(`/counter-sales/${id}`, updateData);
  return response.data.data || response.data;
};

/**
 * Delete counter sale
 */
export const deleteCounterSale = async (id) => {
  const response = await api.delete(`/counter-sales/${id}`);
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
 * Download bill PDF for counter sale order
 */
export const downloadOrderBillPdf = async (id) => {
  const response = await api.get(`/counter-sale/admin/orders/${id}/bill`, {
    responseType: 'blob'
  });
  
  // Create download link
  const blob = new Blob([response.data], { type: 'application/pdf' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `counter-sale-bill-${id}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
  
  return true;
};

/**
 * Regenerate bill PDF for counter sale order
 */
export const regenerateOrderBillPdf = async (id) => {
  const response = await api.post(`/counter-sale/admin/orders/${id}/regenerate-bill`);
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
  markOrderPaid,
  downloadOrderBillPdf,
  regenerateOrderBillPdf
};
