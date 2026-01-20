/**
 * Driver Load Service
 * API calls for driver load management
 */

import api from './api';

/**
 * Get all drivers for assignment dropdown
 */
export const getDriversForAssignment = async () => {
  const response = await api.get('/driver-loads/drivers');
  return response.data;
};

/**
 * Get parties (retailers/wholesalers) for product assignment
 */
export const getPartiesForAssignment = async (search = '', type = '') => {
  const response = await api.get('/driver-loads/parties', {
    params: { search, type }
  });
  return response.data;
};

/**
 * Get all driver loads
 */
export const getAllDriverLoads = async (params = {}) => {
  const response = await api.get('/driver-loads', { params });
  return response.data;
};

/**
 * Get driver load by ID
 */
export const getDriverLoadById = async (id) => {
  const response = await api.get(`/driver-loads/${id}`);
  return response.data;
};

/**
 * Get driver's current load
 */
export const getDriverCurrentLoad = async (driverId) => {
  const response = await api.get(`/driver-loads/driver/${driverId}/current`);
  return response.data;
};

/**
 * Create new driver load
 */
export const createDriverLoad = async (data) => {
  const response = await api.post('/driver-loads', data);
  return response.data;
};

/**
 * Assign driver to picklist
 */
export const assignDriverToPicklist = async (picklistId, driverId) => {
  const response = await api.post(`/driver-loads/assign-picklist/${picklistId}`, { driverId });
  return response.data;
};

/**
 * Add manual products to driver load
 */
export const addManualProducts = async (loadId, products) => {
  const response = await api.post(`/driver-loads/${loadId}/manual-products`, { products });
  return response.data;
};

/**
 * Remove manual product from driver load
 */
export const removeManualProduct = async (loadId, productIndex) => {
  const response = await api.delete(`/driver-loads/${loadId}/manual-products/${productIndex}`);
  return response.data;
};

/**
 * Get unassigned counter sale orders
 */
export const getUnassignedCounterSales = async () => {
  const response = await api.get('/driver-loads/unassigned-counter-sales');
  return response.data;
};

/**
 * Assign counter sales to driver load
 */
export const assignCounterSalesToDriver = async (loadId, orderIds) => {
  const response = await api.post(`/driver-loads/${loadId}/counter-sales`, { orderIds });
  return response.data;
};

/**
 * Remove counter sale from driver load
 */
export const removeCounterSaleFromLoad = async (loadId, orderId) => {
  const response = await api.delete(`/driver-loads/${loadId}/counter-sales/${orderId}`);
  return response.data;
};

/**
 * Finalize driver load
 */
export const finalizeDriverLoad = async (loadId) => {
  const response = await api.post(`/driver-loads/${loadId}/finalize`);
  return response.data;
};

/**
 * Start driver load (driver action)
 */
export const startDriverLoad = async (loadId) => {
  const response = await api.post(`/driver-loads/${loadId}/start`);
  return response.data;
};

/**
 * Get all driver loads with filters
 */
export const getDriverLoads = async (params = {}) => {
  const response = await api.get('/driver-loads', { params });
  return response.data;
};

/**
 * Get driver load statistics
 */
export const getDriverLoadStats = async () => {
  const response = await api.get('/driver-loads/stats');
  return response.data;
};

/**
 * Add counter sale orders to driver load
 */
export const addCounterSaleOrders = async (loadId, orderIds) => {
  const response = await api.post(`/driver-loads/${loadId}/counter-sales`, { orderIds });
  return response.data;
};

/**
 * Complete driver load
 */
export const completeDriverLoad = async (loadId) => {
  const response = await api.post(`/driver-loads/${loadId}/complete`);
  return response.data;
};

/**
 * Get available counter sales (approved, not assigned to driver)
 */
export const getAvailableCounterSales = async () => {
  const response = await api.get('/driver-loads/available-counter-sales');
  return response.data;
};

/**
 * Get products for manual product selection
 */
export const getProducts = async (search = '') => {
  const response = await api.get('/driver-loads/products', {
    params: { search }
  });
  return response.data;
};

/**
 * Assign counter sales only (independent assignment)
 */
export const assignCounterSalesOnly = async (driverId, counterSaleIds, scheduledDate) => {
  const response = await api.post('/driver-loads/assign-counter-sales', {
    driverId,
    counterSaleIds,
    scheduledDate
  });
  return response.data;
};

/**
 * Assign manual products only (independent assignment)
 */
export const assignManualProductsOnly = async (driverId, products, scheduledDate) => {
  const response = await api.post('/driver-loads/assign-manual-products', {
    driverId,
    products,
    scheduledDate
  });
  return response.data;
};

/**
 * Cancel draft driver load
 */
export const cancelDriverLoad = async (loadId) => {
  const response = await api.delete(`/driver-loads/${loadId}/cancel`);
  return response.data;
};

/**
 * Delete driver load with full rollback (works for draft and finalized loads)
 * Restores stock, releases counter sales, clears picklist assignment
 */
export const deleteDriverLoad = async (loadId) => {
  const response = await api.delete(`/driver-loads/${loadId}/delete`);
  return response.data;
};

export default {
  getDriversForAssignment,
  getPartiesForAssignment,
  getAllDriverLoads,
  getDriverLoadById,
  getDriverCurrentLoad,
  createDriverLoad,
  assignDriverToPicklist,
  addManualProducts,
  removeManualProduct,
  getUnassignedCounterSales,
  assignCounterSalesToDriver,
  removeCounterSaleFromLoad,
  finalizeDriverLoad,
  startDriverLoad,
  getDriverLoads,
  getDriverLoadStats,
  addCounterSaleOrders,
  completeDriverLoad,
  getAvailableCounterSales,
  getProducts,
  assignCounterSalesOnly,
  assignManualProductsOnly,
  cancelDriverLoad,
  deleteDriverLoad
};
