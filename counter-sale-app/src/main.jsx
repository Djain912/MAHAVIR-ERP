import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import axios from 'axios';

// Configure axios defaults with environment-based API URL
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
axios.defaults.baseURL = API_URL;

console.log('🌐 Counter Sale App API URL:', API_URL);

// Add auth interceptor
axios.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('counterSaleToken') || 
                  localStorage.getItem('counterSaleAdminToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Add response interceptor for auth errors
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('counterSaleToken');
      localStorage.removeItem('counterSaleAdminToken');
      localStorage.removeItem('counterSaleUser');
      localStorage.removeItem('counterSaleAdmin');
      window.location.href = '/';
    }
    return Promise.reject(error);
  }
);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
