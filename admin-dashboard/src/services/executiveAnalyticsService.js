import api from './api';

export const getExecutiveOverview = async (asOf) => {
  const response = await api.get('/executive-analytics/overview', { params: { asOf } });
  return response.data?.data;
};

export const getExecutiveAnalyticsSection = async (section, params = {}) => {
  const response = await api.get(`/executive-analytics/${section}`, { params });
  return response.data?.data;
};

export default {
  getExecutiveOverview,
  getExecutiveAnalyticsSection
};
