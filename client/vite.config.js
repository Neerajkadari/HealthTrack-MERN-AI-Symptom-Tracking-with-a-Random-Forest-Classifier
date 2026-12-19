/**
 * vite.config.js
 * -----------------------------------------------------------------------------
 * Purpose: configure the React build tool.
 *
 * Two jobs:
 *   1. During development, forward any /api request to the Express server on
 *      port 8080. The browser then talks to one origin (5173), so there is no
 *      CORS problem and the API paths are identical to production.
 *   2. Build the production files into client/dist, which Express serves.
 */

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Every request starting with /api goes to the API server unchanged.
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    // Source maps make a production bug readable in the browser dev tools.
    sourcemap: false,
  },
});
