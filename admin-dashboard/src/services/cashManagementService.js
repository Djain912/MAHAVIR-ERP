/**
 * Cash Management Service
 * Frontend API client for cash management operations
 */

import api from './api';

/**
 * Get all cash entries with filters
 */
export const getAllCashEntries = async (filters = {}) => {
  try {
    const params = new URLSearchParams();
    
    if (filters.source) params.append('source', filters.source);
    if (filters.retailerId) params.append('retailerId', filters.retailerId);
    if (filters.startDate) params.append('startDate', filters.startDate);
    if (filters.endDate) params.append('endDate', filters.endDate);
    if (filters.page) params.append('page', filters.page);
    if (filters.limit) params.append('limit', filters.limit);

    const response = await api.get(`/cash-management?${params.toString()}`);
    return response.data;
  } catch (error) {
    console.error('Error in getAllCashEntries:', error);
    throw error;
  }
};

/**
 * Get single cash entry by ID
 */
export const getCashEntryById = async (entryId) => {
  const response = await api.get(`/cash-management/${entryId}`);
  return response.data;
};

/**
 * Create cash entry
 */
export const createCashEntry = async (entryData) => {
  const response = await api.post('/cash-management', entryData);
  return response.data;
};

/**
 * Update cash entry
 */
export const updateCashEntry = async (entryId, updateData) => {
  const response = await api.put(`/cash-management/${entryId}`, updateData);
  return response.data;
};

/**
 * Delete cash entry
 */
export const deleteCashEntry = async (entryId) => {
  const response = await api.delete(`/cash-management/${entryId}`);
  return response.data;
};

/**
 * Get cash summary
 */
export const getCashSummary = async (startDate, endDate) => {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);

  const response = await api.get(`/cash-management/summary?${params.toString()}`);
  return response.data;
};

/**
 * Get cash by source
 */
export const getCashBySource = async (source, startDate, endDate) => {
  const params = new URLSearchParams();
  params.append('source', source);
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);

  const response = await api.get(`/cash-management/by-source?${params.toString()}`);
  return response.data;
};

/**
 * Get cash by retailer
 */
export const getCashByRetailer = async (retailerId, startDate, endDate) => {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);

  const response = await api.get(`/cash-management/retailer/${retailerId}?${params.toString()}`);
  return response.data;
};

/**
 * Get total cash collected
 */
export const getTotalCashCollected = async (startDate, endDate) => {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);

  const response = await api.get(`/cash-management/total?${params.toString()}`);
  return response.data;
};

/**
 * Download cash report
 */
export const downloadCashReport = async (filters = {}) => {
  const params = new URLSearchParams();
  
  if (filters.source) params.append('source', filters.source);
  if (filters.retailerId) params.append('retailerId', filters.retailerId);
  if (filters.startDate) params.append('startDate', filters.startDate);
  if (filters.endDate) params.append('endDate', filters.endDate);

  const response = await api.get(`/cash-management/report?${params.toString()}`, {
    responseType: 'blob'
  });

  // Create download link
  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `cash-report-${Date.now()}.pdf`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);

  return response.data;
};

export default {
  getAllCashEntries,
  getCashEntryById,
  createCashEntry,
  updateCashEntry,
  deleteCashEntry,
  getCashSummary,
  getCashBySource,
  getCashByRetailer,
  getTotalCashCollected,
  downloadCashReport
};
