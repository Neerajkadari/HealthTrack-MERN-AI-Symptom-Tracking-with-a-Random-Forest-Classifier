/**
 * src/api.test.js
 * -----------------------------------------------------------------------------
 * Purpose: the fetch wrapper's contract, which every page depends on.
 *
 * Three things are worth testing here rather than in a page: the token goes on
 * the request, a non-2xx response becomes a typed ApiError with the server's
 * message and field errors, and a 401 clears the saved session so the app falls
 * back to the sign-in page instead of showing broken screens.
 */

import { describe, test, expect, vi, beforeEach } from 'vitest';
import { api, endpoints, getToken, setToken, ApiError } from './api.js';

/** Build a fake fetch that answers with one JSON body and status. */
function mockFetch(status, body) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

beforeEach(() => {
  localStorage.clear();
});

describe('the request', () => {
  test('sends the saved token as a Bearer header', async () => {
    setToken('test-token');
    global.fetch = mockFetch(200, { ok: true });

    await endpoints.me();

    const [, options] = global.fetch.mock.calls[0];
    expect(options.headers.Authorization).toBe('Bearer test-token');
  });

  test('sends no Authorization header when signed out', async () => {
    global.fetch = mockFetch(200, {});
    await endpoints.modelInfo();
    const [, options] = global.fetch.mock.calls[0];
    expect(options.headers.Authorization).toBeUndefined();
  });

  test('posts a JSON body with the JSON content type', async () => {
    global.fetch = mockFetch(200, { token: 'x', user: {} });
    await endpoints.login({ email: 'a@b.com', password: 'Password123' });

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('/api/auth/login');
    expect(options.method).toBe('POST');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(options.body)).toEqual({ email: 'a@b.com', password: 'Password123' });
  });
});

describe('errors', () => {
  test('turns an error response into an ApiError with fields', async () => {
    global.fetch = mockFetch(400, { error: { message: 'Please fix the highlighted fields.', code: 'bad_request', fields: { severity: 'Severity must be between 1 and 10.' } } });

    await expect(api('/api/patients/me/symptoms', { method: 'POST', body: {} })).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      code: 'bad_request',
      fields: { severity: 'Severity must be between 1 and 10.' },
    });
  });

  test('a 401 clears the stored token', async () => {
    setToken('expired-token');
    global.fetch = mockFetch(401, { error: { message: 'Your session expired. Sign in again.' } });

    await expect(endpoints.me()).rejects.toBeInstanceOf(ApiError);
    expect(getToken()).toBeNull();
  });
});
