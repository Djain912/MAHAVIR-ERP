import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',  // Listen on all interfaces - no IP specific
    port: 3001,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',  // Backend always on same machine
        changeOrigin: true
      }
    }
  }
});
