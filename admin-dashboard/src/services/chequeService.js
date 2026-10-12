/**
 * Cheque Management Service
 * Frontend API client for cheque operations
 */

import api from './api';

/**
 * Get all cheques with filters
 */
export const getAllCheques = async (filters = {}) => {
  try {
    const params = new URLSearchParams();
    
    if (filters.startDate) params.append('startDate', filters.startDate);
    if (filters.endDate) params.append('endDate', filters.endDate);
    if (filters.submitStartDate) params.append('submitStartDate', filters.submitStartDate);
    if (filters.submitEndDate) params.append('submitEndDate', filters.submitEndDate);
    if (filters.status) params.append('status', filters.status);
    if (filters.statusDateFrom) params.append('statusDateFrom', filters.statusDateFrom);
    if (filters.statusDateTo) params.append('statusDateTo', filters.statusDateTo);
    if (filters.depositedDateFrom) params.append('depositedDateFrom', filters.depositedDateFrom);
    if (filters.depositedDateTo) params.append('depositedDateTo', filters.depositedDateTo);
    if (filters.bankName) params.append('bankName', filters.bankName);
    if (filters.retailerId) params.append('retailerId', filters.retailerId);
    if (filters.customerName) params.append('customerName', filters.customerName);
    if (filters.driverId) params.append('driverId', filters.driverId);
    if (filters.chequeNumber) params.append('chequeNumber', filters.chequeNumber);
    if (filters.amount) params.append('amount', filters.amount);
    if (filters.parentChequeId) params.append('parentChequeId', filters.parentChequeId);
    if (filters.isRecoveryCheque) params.append('isRecoveryCheque', filters.isRecoveryCheque);
    if (filters.excludeBounced) params.append('excludeBounced', filters.excludeBounced);
    if (filters.source) params.append('source', filters.source);
    if (filters.page) params.append('page', filters.page);
    if (filters.limit) params.append('limit', filters.limit);
    if (filters.sortBy) params.append('sortBy', filters.sortBy);
    if (filters.sortOrder) params.append('sortOrder', filters.sortOrder);

    const response = await api.get(`/cheques?${params.toString()}`);
    return response.data;
  } catch (error) {
    console.error('Error in getAllCheques:', error);
    throw error;
  }
};

/**
 * Get single cheque by ID
 */
export const getChequeById = async (chequeId) => {
  const response = await api.get(`/cheques/${chequeId}`);
  return response.data;
};

/**
 * Create new cheque
 */
export const createCheque = async (chequeData) => {
  const response = await api.post('/cheques', chequeData);
  return response.data;
};

/**
 * Update cheque status
 */
export const updateChequeStatus = async (chequeId, status, remarks = '', bounceFine = undefined, statusDate = undefined) => {
  const response = await api.put(`/cheques/${chequeId}/status`, {
    status,
    remarks,
    ...(bounceFine !== undefined ? { bounceFine } : {}),
    ...(statusDate ? { statusDate } : {})
  });
  return response.data;
};

/**
 * Update cheque data
 */
export const updateCheque = async (chequeId, updateData) => {
  const response = await api.put(`/cheques/${chequeId}`, updateData);
  return response.data;
};

/**
 * Bulk update cheque status
 */
export const bulkUpdateChequeStatus = async (chequeIds, status, remarks = '', statusDate = '') => {
  const response = await api.put('/cheques/bulk-status', {
    chequeIds,
    status,
    remarks,
    ...(statusDate ? { statusDate } : {})
  });
  return response.data;
};

/**
 * Delete cheque (admin only)
 */
export const deleteCheque = async (chequeId) => {
  const response = await api.delete(`/cheques/${chequeId}`);
  return response.data;
};

/**
 * Get cheque summary
 */
export const getChequeSummary = async (startDate, endDate) => {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);

  const response = await api.get(`/cheques/summary?${params.toString()}`);
  return response.data;
};

/**
 * Get bank-wise summary
 */
export const getBankWiseSummary = async (startDate, endDate) => {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);

  const response = await api.get(`/cheques/bank-summary?${params.toString()}`);
  return response.data;
};

/**
 * Get cheque statistics
 */
export const getChequeStats = async () => {
  const response = await api.get('/cheques/stats');
  return response.data;
};

/**
 * Search bounced cheques for recovery
 * @param {string} searchTerm - Search by cheque number, customer name, bank name
 */
export const searchBouncedCheques = async (searchTerm) => {
  try {
    const params = new URLSearchParams();
    params.append('status', 'Bounced');
    if (searchTerm) params.append('search', searchTerm);
    params.append('limit', '50');
    
    const response = await api.get(`/cheques/bounced-search?${params.toString()}`);
    return response.data;
  } catch (error) {
    console.error('Error searching bounced cheques:', error);
    throw error;
  }
};

/**
 * Record bounce recovery for a cheque
 * @param {string} chequeId - Parent cheque ID
 * @param {object} recoveryData - Recovery details (method, amount, cheque details if applicable)
 */
export const recordBounceRecovery = async (chequeId, recoveryData) => {
  try {
    const response = await api.post(`/cheques/${chequeId}/recovery`, recoveryData);
    return response.data;
  } catch (error) {
    console.error('Error recording bounce recovery:', error);
    throw error;
  }
};

/**
 * Import cheques from sales
 */
export const importChequesFromSales = async () => {
  const response = await api.post('/cheques/import-from-sales');
  return response.data;
};

/**
 * Download PDF report for selected cheques only
 */
export const downloadChequePDF = async (filters = {}) => {
  const params = new URLSearchParams();
  
  // If specific cheque IDs are provided, use those
  if (filters.chequeIds && filters.chequeIds.length > 0) {
    params.append('chequeIds', filters.chequeIds.join(','));
  }
  
  if (filters.startDate) params.append('startDate', filters.startDate);
  if (filters.endDate) params.append('endDate', filters.endDate);
  if (filters.status) params.append('status', filters.status);
  if (filters.bankName) params.append('bankName', filters.bankName);
  if (filters.retailerId) params.append('retailerId', filters.retailerId);
  if (filters.customerName) params.append('customerName', filters.customerName);
  if (filters.driverId) params.append('driverId', filters.driverId);
  if (filters.amount) params.append('amount', filters.amount);
  if (filters.amountMin) params.append('amountMin', filters.amountMin);
  if (filters.amountMax) params.append('amountMax', filters.amountMax);

  const response = await api.get(`/cheques/pdf?${params.toString()}`, {
    responseType: 'blob'
  });

  // Create download link
  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `cheque-report-${Date.now()}.pdf`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);

  return response.data;
};

/** Export selected bounce cases, including their complete recovery trees. */
export const downloadBouncedRecoveryPDF = async (chequeIds) => {
  const response = await api.post('/cheques/bounced-pdf', { chequeIds }, { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `bounced-recovery-report-${Date.now()}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  return response.data;
};

export default {
  getAllCheques,
  getChequeById,
  createCheque,
  updateCheque,
  updateChequeStatus,
  bulkUpdateChequeStatus,
  deleteCheque,
  getChequeSummary,
  getBankWiseSummary,
  getChequeStats,
  searchBouncedCheques,
  recordBounceRecovery,
  importChequesFromSales,
  downloadChequePDF,
  downloadBouncedRecoveryPDF
};
