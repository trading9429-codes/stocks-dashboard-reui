import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: '../src/public',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:5000',
      '/new-stocks': 'http://localhost:5000',
      '/clear-live': 'http://localhost:5000',
      '/clear-history': 'http://localhost:5000',
      '/vapid-public-key': 'http://localhost:5000',
      '/subscribe': 'http://localhost:5000',
      '/unsubscribe': 'http://localhost:5000',
      '/health': 'http://localhost:5000',
      '/test-telegram': 'http://localhost:5000',
      '/ws': {
        target: 'ws://localhost:5000',
        ws: true,
      },
    },
  },
});
