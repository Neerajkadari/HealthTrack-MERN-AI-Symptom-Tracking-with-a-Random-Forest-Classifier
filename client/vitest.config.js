/**
 * vitest.config.js
 * -----------------------------------------------------------------------------
 * Purpose: run the client's unit and component tests.
 *
 * jsdom gives the tests a browser-like DOM without a browser. The setup file adds
 * the matchers from @testing-library/jest-dom (toBeInTheDocument and friends) and
 * clears the fake storage between tests.
 *
 * Run with `npm test` inside client/, or `npm run test:client` at the repo root.
 */

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
    restoreMocks: true,
  },
});
