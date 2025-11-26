/**
 * Bill Generation Service
 * API calls for wholesaler bill generation
 */

import api from './api';

export const getWholesalersWithSummary = async (startDate, endDate) => {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);

  const response = await api.get(`/bills/wholesalers?${params.toString()}`);
  return response;
};

export const getWholesalerBillData = async (wholesalerId, startDate, endDate) => {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);

  const response = await api.get(`/bills/wholesaler/${wholesalerId}?${params.toString()}`);
  return response.data;
};

export const generatePDFBill = async (wholesalerId, startDate, endDate) => {
  const response = await api.post('/bills/generate-pdf', {
    wholesalerId,
    startDate,
    endDate
  }, {
    responseType: 'blob'
  });
  
  // Create download link
  const blob = new Blob([response], { type: 'application/pdf' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `bill-${Date.now()}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
  
  return true;
};
