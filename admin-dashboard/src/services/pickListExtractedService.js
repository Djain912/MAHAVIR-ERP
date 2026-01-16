/**
 * PickList Extracted Service v2.0
 * API calls for extracted pick list operations
 * Updated: Added approval workflow API methods
 */

import api from './api';

export const uploadAndExtractPickList = async (file) => {
  const formData = new FormData();
  formData.append('pdf', file);
  
  const response = await api.post('/picklists-extracted/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data'
    }
  });
  return response.data;
};

export const getAllPickLists = async (filters = {}) => {
  const params = new URLSearchParams();
  
  if (filters.search) params.append('search', filters.search);
  if (filters.active !== undefined) params.append('active', filters.active);
  if (filters.vehicleNumber) params.append('vehicleNumber', filters.vehicleNumber);
  if (filters.salesMan) params.append('salesMan', filters.salesMan);
  if (filters.loadoutType) params.append('loadoutType', filters.loadoutType);
  if (filters.approvalStatus) params.append('approvalStatus', filters.approvalStatus);
  if (filters.page) params.append('page', filters.page);
  if (filters.limit) params.append('limit', filters.limit);

  const response = await api.get(`/picklists-extracted?${params.toString()}`);
  return response.data;
};

export const getPickListById = async (id) => {
  const response = await api.get(`/picklists-extracted/${id}`);
  return response.data.data || response.data;
};

export const getPickListByNumber = async (pickListNumber) => {
  const response = await api.get(`/picklists-extracted/number/${pickListNumber}`);
  return response.data.data || response.data;
};

export const updatePickList = async (id, data) => {
  const response = await api.put(`/picklists-extracted/${id}`, data);
  return response.data.data || response.data;
};

export const deletePickList = async (id) => {
  const response = await api.delete(`/picklists-extracted/${id}`);
  return response.data.data || response.data;
};

export const getPickListStats = async () => {
  const response = await api.get('/picklists-extracted/stats/summary');
  return response.data;
};

// =========== APPROVAL WORKFLOW APIs ===========

/**
 * Approve a pick list and reduce stock by sell qty
 */
export const approvePickList = async (id, data = {}) => {
  const response = await api.post(`/picklists-extracted/${id}/approve`, data);
  return response.data.data || response.data;
};

/**
 * Reject a pick list
 */
export const rejectPickList = async (id, data = {}) => {
  const response = await api.post(`/picklists-extracted/${id}/reject`, data);
  return response.data.data || response.data;
};

/**
 * FAST: Approve AND assign driver in ONE call (saves 1-2 seconds)
 * @param {string} id - Picklist ID
 * @param {string} driverId - Driver ID to assign
 * @param {string} notes - Optional approval notes
 */
export const quickApproveAndAssign = async (id, driverId, notes = '') => {
  const response = await api.post(`/picklists-extracted/${id}/quick-assign`, { driverId, notes });
  return response.data.data || response.data;
};

/**
 * Re-extract data from PDF (updates expectedCollection, totalCollected, etc.)
 */
export const reExtractPickList = async (id) => {
  const response = await api.post(`/picklists-extracted/${id}/re-extract`);
  return response.data.data || response.data;
};

/**
 * Get pending pick lists for approval
 */
export const getPendingPickLists = async () => {
  const response = await api.get('/picklists-extracted/pending');
  return response.data;
};

/**
 * Get RGB items from approved pick lists for reconciliation
 */
export const getRGBItemsForReconciliation = async (filters = {}) => {
  const params = new URLSearchParams();
  if (filters.startDate) params.append('startDate', filters.startDate);
  if (filters.endDate) params.append('endDate', filters.endDate);
  if (filters.vehicleNumber) params.append('vehicleNumber', filters.vehicleNumber);
  if (filters.isReconciled !== undefined) params.append('isReconciled', filters.isReconciled);
  
  const response = await api.get(`/picklists-extracted/rgb-items?${params.toString()}`);
  return response.data.data || response.data;
};

// =========== RGB Tracking APIs ===========
export const getRGBTracking = async (filters = {}) => {
  const params = new URLSearchParams();
  if (filters.pickListId) params.append('pickListId', filters.pickListId);
  if (filters.driverId) params.append('driverId', filters.driverId);
  if (filters.status) params.append('status', filters.status);
  
  const response = await api.get(`/picklists-extracted/rgb-tracking?${params.toString()}`);
  return response.data;
};

export const getRGBTrackingById = async (id) => {
  const response = await api.get(`/picklists-extracted/rgb-tracking/${id}`);
  return response.data.data || response.data;
};

export const getRGBStats = async () => {
  const response = await api.get('/picklists-extracted/rgb-tracking/stats/summary');
  return response.data;
};
