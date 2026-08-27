/**
 * Loader Service
 * API calls for loader (warehouse staff) management
 */

import api from './api';

export const getAllLoaders = async (filters = {}) => {
  const params = new URLSearchParams(filters).toString();
  const response = await api.get(`/loaders?${params}`);
  return response.data.data || response.data;
};

export const getLoaderById = async (id) => {
  const response = await api.get(`/loaders/${id}`);
  return response.data.data || response.data;
};

export const createLoader = async (loaderData) => {
  const response = await api.post('/loaders', loaderData);
  return response.data.data || response.data;
};

export const updateLoader = async (id, loaderData) => {
  const response = await api.put(`/loaders/${id}`, loaderData);
  return response.data.data || response.data;
};

export const updateLoaderSalaryRates = async (id, rateData) => {
  const response = await api.put(`/loaders/${id}/salary-rates`, rateData);
  return response.data.data || response.data;
};

export const deleteLoader = async (id) => {
  const response = await api.delete(`/loaders/${id}`);
  return response.data.data || response.data;
};

export default {
  getAllLoaders,
  getLoaderById,
  createLoader,
  updateLoader,
  updateLoaderSalaryRates,
  deleteLoader
};
