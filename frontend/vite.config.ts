import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Reenvía /api al backend local para trabajar bajo el mismo origen en desarrollo
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
});
