/**
 * PickList Service
 * API calls for picklist management
 */

import api from './api';

/**
 * Upload PDF and create picklist
 */
export const uploadPickList = async (file) => {
  const formData = new FormData();
  formData.append('pdf', file);

  const response = await api.post('/picklists/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response;
};

/**
 * Get all picklists with filters
 */
export const getAllPickLists = async (filters = {}) => {
  try {
    const params = new URLSearchParams();
    
    if (filters.search) params.append('search', filters.search);
    if (filters.category) params.append('category', filters.category);
    if (filters.status) params.append('status', filters.status);
    if (filters.startDate) params.append('startDate', filters.startDate);
    if (filters.endDate) params.append('endDate', filters.endDate);
    if (filters.page) params.append('page', filters.page);
    if (filters.limit) params.append('limit', filters.limit);

    const response = await api.get(`/picklists?${params.toString()}`);
    return response;
  } catch (error) {
    console.error('Error in getAllPickLists:', error);
    throw error;
  }
};

/**
 * Get picklist by ID
 */
export const getPickListById = async (id) => {
  const response = await api.get(`/picklists/${id}`);
  return response.data.data; // Extract pickList from { success, message, data: pickList }
};

/**
 * Update picklist
 */
export const updatePickList = async (id, data) => {
  const response = await api.put(`/picklists/${id}`, data);
  return response.data;
};

/**
 * Delete picklist
 */
export const deletePickList = async (id) => {
  const response = await api.delete(`/picklists/${id}`);
  return response.data;
};

/**
 * Get picklist statistics
 */
export const getPickListStats = async () => {
  const response = await api.get('/picklists/stats');
  return response.data;
};

/**
 * Download picklist PDF
 */
export const downloadPickList = async (id, fileName) => {
  const response = await api.get(`/picklists/${id}/download`, {
    responseType: 'blob',
  });
  
  // Create download link
  const url = window.URL.createObjectURL(new Blob([response]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName || 'picklist.pdf');
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

/**
 * Confirm picklist and deduct stock
 */
export const confirmPickList = async (id, items) => {
  const response = await api.post(`/picklists/${id}/confirm`, {
    items: items // Send the items that user sees and confirms
  });
  return response.data;
};

/**
 * Get RGB reconciliation data
 */
export const getRGBReconciliation = async (id) => {
  const response = await api.get(`/picklists/${id}/rgb-reconciliation`);
  return response.data;
};
