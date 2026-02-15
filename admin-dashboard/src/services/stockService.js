/**
 * Stock Service
 * API calls for stock management
 */

import api from './api';

export const getAllStock = async (filters = {}) => {
  const params = new URLSearchParams(filters).toString();
  const response = await api.get(`/stock?${params}`);
  return response.data.data || response.data;
};

export const createStock = async (stockData) => {
  const response = await api.post('/stock', stockData);
  return response.data.data || response.data;
};

export const createStockIn = async (stockData) => {
  const response = await api.post('/stock', stockData);
  return response.data.data || response.data;
};

export const getStockSummary = async () => {
  const response = await api.get('/stock/available/summary');
  return response.data.data || response.data;
};

export const getAvailableStockSummary = async () => {
  const response = await api.get('/stock/available/summary');
  return response.data.data || response.data;
};

export const getAvailableStockByProduct = async (productId) => {
  const response = await api.get(`/stock/available/product/${productId}`);
  return response.data.data || response.data;
};

export const getLowStockAlerts = async (threshold = 10) => {
  const response = await api.get(`/stock/alerts/low?threshold=${threshold}`);
  return response.data.data || response.data;
};

export const getStockStats = async (startDate, endDate) => {
  const params = new URLSearchParams({ startDate, endDate }).toString();
  const response = await api.get(`/stock/stats?${params}`);
  return response.data.data || response.data;
};

export const returnDamagedStock = async (stockId, returnData) => {
  const response = await api.patch(`/stock/${stockId}/return`, returnData);
  return response.data.data || response.data;
};

export const getDamagedStock = async () => {
  const response = await api.get('/stock/returns/list');
  return response.data.data || response.data;
};

// ============================================
// PURCHASE BILL API CALLS (Bill-wise stock management)
// ============================================

/**
 * Create a new purchase bill with multiple products
 * @param {Object} billData - { invoiceNumber, lrNumber, vehicleNumber, billDate, items: [{productId, quantityBoxes, purchaseRate}] }
 */
export const createPurchaseBill = async (billData) => {
  const response = await api.post('/purchase-bills', billData);
  return response.data;
};

/**
 * Get all purchase bills with filters
 * @param {Object} filters - { invoiceNumber, status, startDate, endDate, page, limit }
 */
export const getAllPurchaseBills = async (filters = {}) => {
  const params = new URLSearchParams(filters).toString();
  const response = await api.get(`/purchase-bills?${params}`);
  return response.data;
};

/**
 * Get a single purchase bill by ID
 */
export const getPurchaseBillById = async (billId) => {
  const response = await api.get(`/purchase-bills/${billId}`);
  return response.data;
};

/**
 * Return pieces from a specific item in a bill
 * @param {String} billId - Bill ID
 * @param {Number} itemIndex - Index of the item in the bill
 * @param {Object} returnData - { pieces, reason }
 */
export const returnPiecesFromBill = async (billId, itemIndex, returnData) => {
  const response = await api.post(`/purchase-bills/${billId}/return/${itemIndex}`, returnData);
  return response.data;
};

/**
 * Return any product within an existing bill (even if not originally in the bill)
 * @param {String} billId - Bill ID
 * @param {Object} returnData - { productId, pieces, reason }
 */
export const returnAnyProductInBill = async (billId, returnData) => {
  const response = await api.post(`/purchase-bills/${billId}/return-product`, returnData);
  return response.data;
};

/**
 * Standalone return: return any product (not tied to any bill)
 * @param {Object} returnData - { productId, pieces, reason }
 */
export const returnProductStandalone = async (returnData) => {
  const response = await api.post('/purchase-bills/return-standalone', returnData);
  return response.data;
};

/**
 * Get purchase summary grouped by product
 */
export const getPurchaseSummaryByProduct = async () => {
  const response = await api.get('/purchase-bills/summary/by-product');
  return response.data;
};

/**
 * Get bill statistics
 */
export const getBillStats = async (startDate, endDate) => {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);
  const response = await api.get(`/purchase-bills/stats?${params.toString()}`);
  return response.data;
};

/**
 * Delete a purchase bill (only if no returns made)
 */
export const deletePurchaseBill = async (billId) => {
  const response = await api.delete(`/purchase-bills/${billId}`);
  return response.data;
};

