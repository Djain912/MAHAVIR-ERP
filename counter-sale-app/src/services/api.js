/**
 * Counter Sale App - API Service Configuration
 * 
 * Environment-based API URL:
 * - Development: Uses .env (local network IP)
 * - Production: Uses .env.production (deployed backend URL)
 */

import axios from 'axios';

// Auto-switches between local and production based on build mode
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

console.log('🌐 Counter Sale App API URL:', API_URL);

// Create axios instance
const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('counterSaleToken') || 
                  localStorage.getItem('counterSaleAdminToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('counterSaleToken');
      localStorage.removeItem('counterSaleAdminToken');
      localStorage.removeItem('counterSaleUser');
      localStorage.removeItem('counterSaleAdmin');
      window.location.href = '/';
    }
    return Promise.reject(error);
  }
);

export default api;
