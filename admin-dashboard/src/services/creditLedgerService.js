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
export const getInvoiceDetails = async (invoiceNumber) => {
  const response = await api.get(`${CREDIT_LEDGER_API}/invoice/${invoiceNumber}`);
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
export const getDayWiseInvoiceReport = async (filters = {}) => {
  const response = await api.get(`${CREDIT_LEDGER_API}/invoice-report`, {
    params: filters
  });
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
  allocatePaymentToInvoices,
  getDayWiseInvoiceReport
};
