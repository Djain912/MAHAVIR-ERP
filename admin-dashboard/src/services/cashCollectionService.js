import api from './api';

export const searchSettlementShops = async (query, signal) => {
  const response = await api.get('/cash-collections/shop-search', { params: { q: query }, signal });
  return response.data.data;
};

/**
 * Submit cash collection
 */
export const submitCashCollection = async (collectionData) => {
  try {
    const response = await api.post('/cash-collections', collectionData);
    return response.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

/**
 * Get all cash collections with filters
 */
export const getAllCashCollections = async (filters = {}) => {
  try {
    const params = new URLSearchParams();
    
    if (filters.driverId) params.append('driverId', filters.driverId);
    if (filters.status) params.append('status', filters.status);
    if (filters.startDate) params.append('startDate', filters.startDate);
    if (filters.endDate) params.append('endDate', filters.endDate);
    if (filters.page) params.append('page', filters.page);
    if (filters.limit) params.append('limit', filters.limit);
    if (filters.includeSalesQty) params.append('includeSalesQty', 'true');

    const response = await api.get(`/cash-collections?${params.toString()}`);
    return response.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

/**
 * Get cash collection by ID
 */
export const getCashCollectionById = async (id) => {
  try {
    const response = await api.get(`/cash-collections/${id}`);
    return response.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

/**
 * Verify cash collection
 */
export const verifyCashCollection = async (id, notes = '') => {
  try {
    const response = await api.patch(`/cash-collections/${id}/verify`, { notes });
    return response.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

/**
 * Reconcile cash collection
 */
export const reconcileCashCollection = async (id, notes = '') => {
  try {
    const response = await api.patch(`/cash-collections/${id}/reconcile`, { notes });
    return response.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

/**
 * Update cash collection
 */
export const updateCashCollection = async (id, collectionData) => {
  try {
    const response = await api.put(`/cash-collections/${id}`, collectionData);
    return response.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

/**
 * Get driver cash statistics
 */
export const getDriverCashStats = async (driverId, startDate, endDate) => {
  try {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);

    const response = await api.get(`/cash-collections/stats/${driverId}?${params.toString()}`);
    return response.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

/**
 * Delete cash collection
 */
export const deleteCashCollection = async (id) => {
  try {
    const response = await api.delete(`/cash-collections/${id}`);
    return response.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

/**
 * Get all cash collections (alias for admin dashboard)
 */
export const getCashCollections = async (filters = {}) => {
  return getAllCashCollections(filters);
};

/**
 * Update collection details (cheque, credit, bounce)
 */
export const updateCollectionDetails = async (id, details) => {
  try {
    const response = await api.patch(`/cash-collections/${id}/details`, details);
    return response.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

/**
 * Get outstanding invoices for a customer
 */
export const getOutstandingInvoices = async (customerId) => {
  try {
    const response = await api.get(`/cash-collections/invoices/outstanding/${customerId}`);
    return response.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

/**
 * Delete allocation from bifurcation
 */
export const deleteAllocation = async (collectionId, allocationType, allocationId) => {
  try {
    const response = await api.delete(`/cash-collections/${collectionId}/allocation/${allocationType}/${allocationId}`);
    return response.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

// ===== Bifurcation Draft (server-side auto-save/restore) =====

/**
 * Save bifurcation draft to server
 */
export const saveBifurcationDraft = async (collectionId, draftData) => {
  try {
    const response = await api.post(`/cash-collections/${collectionId}/draft`, draftData);
    return response.data;
  } catch (error) {
    console.error('[DraftService] Save error:', error);
    return { success: false };
  }
};

/**
 * Get bifurcation draft from server
 */
export const getBifurcationDraft = async (collectionId) => {
  try {
    const response = await api.get(`/cash-collections/${collectionId}/draft`);
    return response.data;
  } catch (error) {
    console.error('[DraftService] Get error:', error);
    return { success: false, draft: null };
  }
};

/**
 * Delete bifurcation draft from server
 */
export const deleteBifurcationDraft = async (collectionId) => {
  try {
    const response = await api.delete(`/cash-collections/${collectionId}/draft`);
    return response.data;
  } catch (error) {
    console.error('[DraftService] Delete error:', error);
    return { success: false };
  }
};

// Get driver's available credit for non-premium store allocations
export const getDriverAvailableCredit = async (driverId) => {
  try {
    const response = await api.get(`/cash-collections/available-credit/${driverId}`);
    return response.data?.data || response.data;
  } catch (error) {
    console.error('[CreditService] getDriverAvailableCredit error:', error);
    return { creditLimit: 0, isUnlimited: true, availableCredit: Infinity, totalNonPremiumOutstanding: 0 };
  }
};

/**
 * Unlock a fully-segregated collection so it can be edited (Admin only)
 */
export const unlockCollection = async (id) => {
  try {
    const response = await api.patch(`/cash-collections/${id}/unlock`);
    return response.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

/**
 * Surgically update a single allocation entry and propagate changes downstream
 */
export const surgicalUpdateAllocation = async (id, tab, allocationId, newData) => {
  try {
    const response = await api.patch(`/cash-collections/${id}/surgical-update`, {
      tab,
      allocationId,
      newData
    });
    return response.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};
