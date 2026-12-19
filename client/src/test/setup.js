/**
 * src/test/setup.js
 * -----------------------------------------------------------------------------
 * Purpose: the small amount of setup every client test needs.
 *
 *   - jest-dom matchers, so a test can say toBeInTheDocument()
 *   - a clean localStorage and a clean DOM between tests, so one test cannot
 *     leak a saved token or a rendered tree into the next
 *   - a matchMedia stub, which jsdom does not implement and some layouts ask for
 */

import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// jsdom has no matchMedia; the app never depends on it, but some libraries ask.
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
}
