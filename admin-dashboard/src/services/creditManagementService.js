/**
 * Credit Management Service
 * Frontend API client for credit management operations
 */

import api from './api';

/**
 * Get all credit records with filters
 */
export const getAllCreditRecords = async (filters = {}) => {
  try {
    const params = new URLSearchParams();
    
    if (filters.partyType) params.append('partyType', filters.partyType);
    if (filters.creditStatus) params.append('creditStatus', filters.creditStatus);
    if (filters.search) params.append('search', filters.search);
    if (filters.page) params.append('page', filters.page);
    if (filters.limit) params.append('limit', filters.limit);

    const response = await api.get(`/credit-management?${params.toString()}`);
    return response.data;
  } catch (error) {
    console.error('Error in getAllCreditRecords:', error);
    throw error;
  }
};

/**
 * Get single credit record by ID
 */
export const getCreditRecordById = async (creditId) => {
  const response = await api.get(`/credit-management/${creditId}`);
  return response.data;
};

/**
 * Get credit record by party
 */
export const getCreditRecordByParty = async (partyType, partyId) => {
  const response = await api.get(`/credit-management/party/${partyType}/${partyId}`);
  return response.data;
};

/**
 * Add credit transaction
 */
export const addCreditTransaction = async (creditId, transactionData) => {
  const response = await api.post(`/credit-management/${creditId}/transaction`, transactionData);
  return response.data;
};

/**
 * Record payment
 */
export const recordPayment = async (creditId, paymentData) => {
  const response = await api.post(`/credit-management/${creditId}/payment`, paymentData);
  return response.data;
};

/**
 * Update credit status
 */
export const updateCreditStatus = async (creditId, status) => {
  const response = await api.put(`/credit-management/${creditId}/status`, { status });
  return response.data;
};

/**
 * Update credit limit
 */
export const updateCreditLimit = async (creditId, creditLimit) => {
  const response = await api.put(`/credit-management/${creditId}/limit`, { creditLimit });
  return response.data;
};

/**
 * Get credit summary
 */
export const getCreditSummary = async () => {
  const response = await api.get('/credit-management/summary');
  return response.data;
};

/**
 * Get overdue credits
 */
export const getOverdueCredits = async () => {
  const response = await api.get('/credit-management/overdue');
  return response.data;
};

/**
 * Sync all parties from retailers and wholesalers
 */
export const syncAllParties = async () => {
  const response = await api.post('/credit-management/sync-parties');
  return response.data;
};

/**
 * Merge duplicate parties (source -> target)
 */
export const mergeParties = async ({ partyType, sourcePartyId, targetPartyId, remarks = '' }) => {
  const response = await api.post('/credit-management/merge-parties', {
    partyType,
    sourcePartyId,
    targetPartyId,
    remarks,
    password: 'xx'
  });
  return response.data;
};

/**
 * Get credit history for a party
 */
export const getPartyHistory = async (partyType, partyId, startDate, endDate) => {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);

  const response = await api.get(`/credit-management/history/${partyType}/${partyId}?${params.toString()}`);
  return response.data;
};

/**
 * Download credit report
 */
export const downloadCreditReport = async (filters = {}) => {
  const params = new URLSearchParams();
  
  if (filters.partyType) params.append('partyType', filters.partyType);
  if (filters.creditStatus) params.append('creditStatus', filters.creditStatus);
  if (filters.startDate) params.append('startDate', filters.startDate);
  if (filters.endDate) params.append('endDate', filters.endDate);

  const response = await api.get(`/credit-management/report?${params.toString()}`, {
    responseType: 'blob'
  });

  // Create download link
  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `credit-report-${Date.now()}.pdf`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);

  return response.data;
};

export default {
  getAllCreditRecords,
  getCreditRecordById,
  getCreditRecordByParty,
  addCreditTransaction,
  recordPayment,
  updateCreditStatus,
  updateCreditLimit,
  getCreditSummary,
  getOverdueCredits,
  syncAllParties,
  mergeParties,
  getPartyHistory,
  downloadCreditReport
};
