/**
 * Credit Ledger Service
 * Frontend API calls for credit ledger management
 */

import api from './api';

const CREDIT_LEDGER_API = '/credit-ledger';

/**
 * Create a ledger entry
 */
export const createLedgerEntry = async (entryData) => {
  try {
    console.log('[creditLedgerService] Sending entry data:', entryData);
    const response = await api.post(`${CREDIT_LEDGER_API}/entry`, entryData);
    console.log('[creditLedgerService] Success:', response.data);
    return response.data;
  } catch (error) {
    console.error('[creditLedgerService] Error:', error);
    console.error('[creditLedgerService] Error response:', error.response?.data);
    console.error('[creditLedgerService] Error status:', error.response?.status);
    throw error;
  }
};

/**
 * Get customer's ledger
 */
export const getCustomerLedger = async (customerId, filters = {}) => {
  const response = await api.get(`${CREDIT_LEDGER_API}/customer/${customerId}`, {
    params: filters
  });
  return response.data;
};

/**
 * Get invoice details
 */
export const getInvoiceDetails = async (invoiceNumber, billId) => {
  const response = await api.get(`${CREDIT_LEDGER_API}/invoice/${encodeURIComponent(invoiceNumber)}`, { params: { billId } });
  return response.data;
};

/**
 * Get driver-wise credit summary
 */
export const getDriverCreditSummary = async (driverId, filters = {}) => {
  const response = await api.get(`${CREDIT_LEDGER_API}/driver/${driverId}`, {
    params: filters
  });
  return response.data;
};

/**
 * Handle cheque bounce
 */
export const handleChequeBounce = async (chequeId, bounceData) => {
  const response = await api.post(`${CREDIT_LEDGER_API}/cheque-bounce`, {
    chequeId,
    ...bounceData
  });
  return response.data;
};

/**
 * Get overall credit summary
 */
export const getCreditSummary = async (filters = {}) => {
  const response = await api.get(`${CREDIT_LEDGER_API}/summary`, {
    params: filters
  });
  return response.data;
};

/**
 * Get outstanding invoices
 */
export const getOutstandingInvoices = async (filters = {}) => {
  const response = await api.get(`${CREDIT_LEDGER_API}/outstanding-invoices`, {
    params: filters
  });
  return response.data;
};

/**
 * Get paid invoices
 */
export const getPaidInvoices = async (filters = {}) => {
  const response = await api.get(`${CREDIT_LEDGER_API}/paid-invoices`, {
    params: filters
  });
  return response.data;
};

/**
 * Get customer outstanding invoices
 * Returns all pending invoices for a specific customer with amounts
 */
export const getCustomerOutstandingInvoices = async (customerId, customerType = 'Retailer') => {
  const response = await api.get(`${CREDIT_LEDGER_API}/customer-outstanding/${customerId}`, {
    params: { customerType }
  });
  return response.data;
};

/**
 * Download outstanding invoice PDF for a specific customer
 */
export const downloadCustomerOutstandingPDF = async (customerId, customerType = 'Retailer', fileName = null) => {
  const params = new URLSearchParams();
  if (customerType) params.append('customerType', customerType);

  const query = params.toString();
  const urlPath = query
    ? `${CREDIT_LEDGER_API}/customer-outstanding-pdf/${customerId}?${query}`
    : `${CREDIT_LEDGER_API}/customer-outstanding-pdf/${customerId}`;

  const response = await api.get(urlPath, { responseType: 'blob' });

  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName || `outstanding-${Date.now()}.pdf`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);

  return response.data;
};

/**
 * Allocate payment to one or more invoices
 * @param {Object} paymentData - Payment details
 * @param {string} paymentData.customerId - Customer ID
 * @param {string} paymentData.customerName - Customer name
 * @param {string} paymentData.customerType - 'Retailer' or 'Wholesaler'
 * @param {string} paymentData.paymentMode - 'CASH', 'CHEQUE', or 'ONLINE'
 * @param {number} paymentData.totalAmount - Total payment amount
 * @param {Array} paymentData.allocations - Array of {invoiceNumber, amount} pairs
 * @param {Object} paymentData.chequeDetails - If cheque: {chequeNumber, chequeDate, bankName}
 */
export const allocatePaymentToInvoices = async (paymentData) => {
  const response = await api.post(`${CREDIT_LEDGER_API}/allocate-payment`, paymentData);
  return response.data;
};

/**
 * Get day-wise invoice report for Credit Management
 * @param {Object} filters - Optional filters
 * @param {string} filters.startDate - Start date (YYYY-MM-DD)
 * @param {string} filters.endDate - End date (YYYY-MM-DD)
 * @param {string} filters.partyType - 'Retailer' or 'Wholesaler'
 * @param {string} filters.search - Search term for customer name or invoice number
 * @param {string} filters.driverId - Filter by driver/salesman
 */
export const getDayWiseInvoiceReport = async (filters = {}, signal) => {
  const response = await api.get(`${CREDIT_LEDGER_API}/invoice-report`, {
    params: filters,
    signal
  });
  return response.data;
};

/**
 * Upload bank statement and get invoice mapping preview
 */
export const previewBankStatementImport = async ({ file, creditReceivedDate, paymentMode, remark }) => {
  const formData = new FormData();
  formData.append('statement', file);
  formData.append('creditReceivedDate', creditReceivedDate);
  formData.append('paymentMode', paymentMode);
  formData.append('remark', remark || '');

  const response = await api.post(`${CREDIT_LEDGER_API}/import-bank-statement/preview`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data'
    }
  });

  return response.data;
};

/**
 * Confirm and apply selected preview rows
 */
export const confirmBankStatementImport = async ({ rows, creditReceivedDate, paymentMode, remark }) => {
  const response = await api.post(`${CREDIT_LEDGER_API}/import-bank-statement/confirm`, {
    rows,
    creditReceivedDate,
    paymentMode,
    remark: remark || ''
  });

  return response.data;
};

/**
 * Search invoices by invoice number or customer name
 * Used for Credit Received allocation in Collection Details
 * @param {string} search - Search term (invoice number or customer name)
 * @param {string} customerType - Optional: 'Retailer' or 'Wholesaler'
 * @param {number} limit - Max results (default 20)
 */
export const searchInvoices = async (search, customerType = null, limit = 20) => {
  const response = await api.get(`${CREDIT_LEDGER_API}/search-invoices`, {
    params: { search, customerType, limit }
  });
  return response.data;
};

/**
 * Get all ledger entries with filters (for All Parties Ledger view)
 * @param {Object} filters - Optional filters
 * @param {string} filters.startDate - Start date (YYYY-MM-DD)
 * @param {string} filters.endDate - End date (YYYY-MM-DD)
 * @param {string} filters.transactionType - CREDIT_GIVEN, CREDIT_RECEIVED, etc.
 * @param {string} filters.paymentMode - CASH, CHEQUE, ICICI, UNION
 * @param {string} filters.customerType - Retailer, Wholesaler
 * @param {string} filters.search - Search in customer name, invoice number
 * @param {number} filters.page - Page number (default 1)
 * @param {number} filters.limit - Results per page (default 100)
 */
export const getAllLedgerEntries = async (filters = {}) => {
  const response = await api.get(`${CREDIT_LEDGER_API}/all-entries`, {
    params: filters
  });
  return response.data;
};

/**
 * Download PDF report for all ledger entries with filters
 * @param {Object} filters - Same filters as getAllLedgerEntries
 */
export const downloadAllLedgerPDF = async (filters = {}) => {
  const params = new URLSearchParams();
  
  if (filters.startDate) params.append('startDate', filters.startDate);
  if (filters.endDate) params.append('endDate', filters.endDate);
  if (filters.transactionType) params.append('transactionType', filters.transactionType);
  if (filters.paymentMode) params.append('paymentMode', filters.paymentMode);
  if (filters.customerType) params.append('customerType', filters.customerType);
  if (filters.search) params.append('search', filters.search);
  if (filters.bankPaymentStartDate) params.append('bankPaymentStartDate', filters.bankPaymentStartDate);
  if (filters.bankPaymentEndDate) params.append('bankPaymentEndDate', filters.bankPaymentEndDate);

  const response = await api.get(`${CREDIT_LEDGER_API}/all-entries-pdf?${params.toString()}`, {
    responseType: 'blob'
  });

  // Create download link
  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `all-parties-ledger-${Date.now()}.pdf`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);

  return response.data;
};

/**
 * Delete a ledger entry and its corresponding CashCollection allocation
 */
export const deleteLedgerEntry = async (entryId) => {
  const response = await api.delete(`${CREDIT_LEDGER_API}/entry/${entryId}`);
  return response.data;
};

/**
 * Delete all CREDIT_RECEIVED entries for a payment group (same collectionId).
 * Returns deleted entries so caller can pre-fill an edit modal.
 */
export const deletePaymentGroup = async (collectionId) => {
  const response = await api.delete(`${CREDIT_LEDGER_API}/payment-group/${collectionId}`);
  return response.data;
};

/**
 * Bulk delete ledger entries with password verification
 */
export const bulkDeleteLedgerEntries = async (ids, password) => {
  const response = await api.post(`${CREDIT_LEDGER_API}/bulk-delete`, { ids, password });
  return response.data;
};

export default {
  createLedgerEntry,
  getCustomerLedger,
  getInvoiceDetails,
  getDriverCreditSummary,
  handleChequeBounce,
  getCreditSummary,
  getOutstandingInvoices,
  getPaidInvoices,
  getCustomerOutstandingInvoices,
  downloadCustomerOutstandingPDF,
  allocatePaymentToInvoices,
  getDayWiseInvoiceReport,
  previewBankStatementImport,
  confirmBankStatementImport,
  searchInvoices,
  getAllLedgerEntries,
  deleteLedgerEntry,
  deletePaymentGroup,
  bulkDeleteLedgerEntries
};
