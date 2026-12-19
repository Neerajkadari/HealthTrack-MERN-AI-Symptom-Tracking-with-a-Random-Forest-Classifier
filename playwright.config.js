/**
 * playwright.config.js
 * -----------------------------------------------------------------------------
 * Purpose: the browser test run.
 *
 * One command, `npm run test:e2e`, builds the client, starts the app against an
 * in-memory database with the demo accounts seeded, drives a real Chromium
 * through the main flows, and shuts everything down again.
 *
 * The tests are deliberately serial (workers: 1). They share one database, and a
 * run that creates a doctor account would otherwise race another run reading the
 * account list.
 */

const { defineConfig, devices } = require('@playwright/test');

const PORT = Number(process.env.E2E_PORT || 4100);
const BASE_URL = process.env.E2E_BASE_URL || `http://127.0.0.1:${PORT}`;

module.exports = defineConfig({
  testDir: './e2e/specs',
  // A first run compiles the React bundle and seeds six patients, so give the
  // whole suite room; each individual test is short.
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    viewport: { width: 1280, height: 900 },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Serves the built client and the API on one port, with an in-memory database.
    command: 'node server/test/e2e-server.js',
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
