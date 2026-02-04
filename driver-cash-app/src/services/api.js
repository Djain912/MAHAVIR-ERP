import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

// ============================================
// SMART API URL CONFIGURATION
// ============================================
// - Development (Expo Go / npx expo start): Uses local IP
// - Production (APK build): Uses online server
// ============================================

const PRODUCTION_URL = 'https://mahvirbackend.onrender.com/api';
const LOCAL_URL = 'http://192.168.0.127:5000/api'; // Change this to your local IP

// Determine if running in development or production
const isDevelopment = __DEV__;

// Use environment variable if set, otherwise auto-detect
const getApiUrl = () => {
  // If env variable is explicitly set, use it
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  
  // Auto-detect: Development uses local, Production uses online
  return isDevelopment ? LOCAL_URL : PRODUCTION_URL;
};

const API_URL = getApiUrl();

console.log('🌐 API Configuration:');
console.log('   Mode:', isDevelopment ? '🔧 DEVELOPMENT' : '🚀 PRODUCTION');
console.log('   API URL:', API_URL);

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

// Export API_URL for components that need direct fetch access
export { API_URL };
export default api;
