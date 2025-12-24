import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Use environment variable for API URL
// IMPORTANT: This must match your computer's IP address
// Find it: Windows Command Prompt → ipconfig → IPv4 Address
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://172.29.124.180:5000/api';

console.log('🌐 API Configuration:');
console.log('   Env API_URL:', process.env.EXPO_PUBLIC_API_URL);
console.log('   Final API_URL:', API_URL);
console.log('   Backend health: http://172.29.124.180:5000/health');

const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  async (config) => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
        console.log(`📤 ${config.method.toUpperCase()} ${config.url} [Token: ${token.substring(0, 20)}...]`);
      } else {
        console.log(`📤 ${config.method.toUpperCase()} ${config.url} [No token]`);
      }
      return config;
    } catch (error) {
      console.error('Error getting token:', error);
      return config;
    }
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => {
    console.log(`[OK] ${response.config.method.toUpperCase()} ${response.config.url} - ${response.status}`);
    return response;
  },
  async (error) => {
    if (error.response) {
      console.error(`[ERR] ${error.config.method.toUpperCase()} ${error.config.url} - ${error.response.status}:`, error.response.data);
      
      // Handle 401 unauthorized - but don't clear token immediately
      // Let the screen handle it so we can show proper error message
      if (error.response.status === 401) {
        console.warn('[WARN] Authentication failed. Token might be expired or invalid.');
        // Don't auto-remove token here - let the component handle logout
        // This prevents unexpected logouts during network issues
      }
    } else if (error.request) {
      console.error('[ERR] No response received:', error.message);
      console.error('[ERR] Request URL:', error.config?.url);
      console.error('[ERR] Base URL:', error.config?.baseURL);
      console.error('[ERR] Full URL:', `${error.config?.baseURL}${error.config?.url}`);
      console.error('[ERR] Error code:', error.code);
      console.error('\n[FIX] Troubleshooting steps:');
      console.error('  1. Verify backend is running: npm start (in backend folder)');
      console.error('  2. Check your IP: ipconfig (look for IPv4 Address)');
      console.error('  3. Update .env file with correct IP');
      console.error('  4. Restart driver app (Ctrl+C then npm start)');
      console.error('  5. Ensure app and backend on same WiFi network');
    } else {
      console.error('[ERR] Error:', error.message);
    }
    return Promise.reject(error);
  }
);

export default api;
