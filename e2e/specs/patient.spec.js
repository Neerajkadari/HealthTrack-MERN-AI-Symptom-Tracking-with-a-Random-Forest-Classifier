/**
 * e2e/specs/patient.spec.js
 * -----------------------------------------------------------------------------
 * Purpose: what a patient actually does: log a symptom and see it counted, and a
 * brand-new account sees the empty state instead of a dashboard of zeros.
 */

const { test, expect } = require('@playwright/test');
const { signIn, uniqueEmail } = require('../helpers');

test('a patient logs a symptom and it appears on the dashboard', async ({ page }) => {
  await signIn(page, 'patient');

  await page.goto('/app/record');
  await expect(page.getByRole('heading', { name: 'Record a symptom' })).toBeVisible();

  const description = `e2e sore throat ${Date.now()}`;
  await page.locator('#description').fill(description);
  await page.locator('#duration').fill('2 days');
  await page.getByRole('button', { name: 'Save entry' }).click();

  // The confirmation view echoes exactly what was saved.
  await expect(page.getByRole('heading', { name: 'Entry saved' })).toBeVisible();
  await expect(page.locator('.saved-symptom')).toHaveText(description);

  // And the dashboard counts it.
  await page.goto('/app/dashboard');
  await expect(page.getByText('Total entries')).toBeVisible();
  // The entry is in the "Recent entries" table. It also appears in a title
  // attribute on the row, so the first match is the visible cell.
  await expect(page.getByText(description).first()).toBeVisible();
});

test('a new patient sees the empty state, not a page of zeros', async ({ page }) => {
  // Register a real account through the form, so the empty state is the one a
  // new patient actually meets.
  const email = uniqueEmail('empty.state');
  await page.goto('/register');
  await page.locator('#fullName').fill('E2E Empty Patient');
  await page.locator('#email').fill(email);
  await page.locator('#dateOfBirth').fill('1999-04-12');
  await page.locator('#gender').selectOption('prefer_not_to_say');
  await page.locator('#password').fill('Password123');
  await page.locator('#confirmPassword').fill('Password123');
  await page.getByRole('button', { name: 'Create account' }).click();

  // The success screen hands over the patient ID.
  await expect(page.getByRole('heading', { name: 'Registration successful' })).toBeVisible();
  await expect(page.locator('.patient-id')).toHaveText(/HT-P-/);

  // Sign in as that new patient.
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill('Password123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/app/dashboard');

  await expect(page.getByText('Start with one symptom')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Record your first symptom' })).toBeVisible();
  // No headline numbers and no empty tables: the page says one thing.
  await expect(page.getByText('Total entries')).toHaveCount(0);
  await expect(page.getByText('Pattern notes')).toHaveCount(0);
});

test('the dashboard warns when an entry mentions a warning sign', async ({ page }) => {
  await signIn(page, 'patient');

  await page.goto('/app/record');
  await page.locator('#description').fill(`chest pain e2e ${Date.now()}`);
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByRole('heading', { name: 'Entry saved' })).toBeVisible();

  // The rule runs on the patient's own words, so the banner is on the dashboard.
  await page.goto('/app/dashboard');
  const banner = page.getByRole('alert').first();
  await expect(banner).toContainText(/warning sign/i);
  await expect(banner).toContainText(/emergency number/i);
});

test('the insights page shows the counts, not only the model', async ({ page }) => {
  await signIn(page, 'patient');
  await page.goto('/app/insights');

  await expect(page.getByRole('heading', { name: 'Insights' })).toBeVisible();
  await expect(page.getByText('Symptom frequency')).toBeVisible();
  await expect(page.getByText('Severity distribution')).toBeVisible();
  await expect(page.getByText('Repeated symptoms')).toBeVisible();
  await expect(page.getByText('Pattern notes')).toBeVisible();
  // The model half is still there, below the counts.
  await expect(page.getByText('How this works')).toBeVisible();
});

test('the record form refuses an empty entry', async ({ page }) => {
  await signIn(page, 'patient');
  await page.goto('/app/record');

  // The description field is required, so the browser blocks the submit and the
  // page stays on the form.
  await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByRole('heading', { name: 'Record a symptom' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Entry saved' })).toHaveCount(0);
});
