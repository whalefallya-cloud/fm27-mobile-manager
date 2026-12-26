import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: process.env.VITE_BASE_URL || './',
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173
  },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(rawId) {
          const id = rawId.replace(/\\/g, '/');
          if (id.includes('node_modules/three')) return 'three';
          if (id.includes('node_modules/lucide-react')) return 'icons';
          if (id.includes('/src/data/leagues/')) return 'data-leagues';
          return undefined;
        }
      }
    }
  }
});
