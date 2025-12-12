import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,  // Expose to network
    port: 3001,
    proxy: {
      '/api': {
        target: 'http://192.168.29.143:5000',
        changeOrigin: true
      }
    }
  }
});
