/**
 * API Service Configuration
 * Centralized axios instance for API calls
 * 
 * Environment-based API URL:
 * - Development: Uses .env (local network IP)
 * - Production: Uses .env.production (deployed backend URL)
 */

import axios from 'axios';

// Auto-switches between local and production based on build mode
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

console.log('🌐 Admin Dashboard API URL:', API_URL);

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
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors
api.interceptors.response.use(
  (response) => {
    // Return the full response object so services can access response.data
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error.response?.data || error.message);
  }
);

export default api;
