/**
 * e2e/specs/docs.spec.js
 * -----------------------------------------------------------------------------
 * Purpose: the API documentation is part of the product, so it is tested like a
 * page rather than assumed: /docs and /redoc have to load on the running app, and
 * the spec they read has to describe the real routes.
 */

const { test, expect } = require('@playwright/test');

test('/docs loads the interactive API reference', async ({ page }) => {
  await page.goto('/docs');

  // Swagger UI renders the title from the spec, then the operations.
  await expect(page.getByText('HealthTrack API').first()).toBeVisible();
  // The operations are rendered as buttons, and the tags as sections.
  await expect(page.getByText('/api/health').first()).toBeVisible();
  await expect(page.getByText('/api/auth/login').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /\/api\/admin\/accounts/ }).first()).toBeVisible();
});

test('/redoc loads the reference', async ({ page }) => {
  await page.goto('/redoc');

  await expect(page.getByText('HealthTrack API').first()).toBeVisible();
  await expect(page.getByText('/api/auth/login').first()).toBeVisible();
});

test('the OpenAPI document is served and matches the real routes', async ({ request }) => {
  const response = await request.get('/openapi.json');
  expect(response.status()).toBe(200);

  const spec = await response.json();
  expect(spec.openapi).toMatch(/^3\./);
  // Spot-check a route from each portal, including the one added later.
  expect(Object.keys(spec.paths)).toEqual(expect.arrayContaining([
    '/api/health',
    '/api/auth/login',
    '/api/patients/me/symptoms',
    '/api/doctor/overview',
    '/api/admin/accounts/{role}/{id}',
  ]));

  // The document has to describe request bodies, not just list paths.
  expect(spec.paths['/api/auth/login'].post.requestBody).toBeTruthy();
  expect(spec.paths['/api/patients/me/symptoms'].post.requestBody).toBeTruthy();
});
