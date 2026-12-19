/**
 * e2e/specs/patient.spec.js
 * -----------------------------------------------------------------------------
 * Purpose: what a patient actually does: log a symptom, see it counted, meet the
 * red-flag banner when a rule fires, and run the optional analysis.
 *
 * The analysis run is a read of the seeded demo patient only after the entry is
 * saved under a unique description; nothing here writes demo data of its own
 * beyond the entries it creates in the throwaway test database.
 */

const { test, expect } = require('@playwright/test');
const { signIn, uniqueEmail } = require('../helpers');

test('a patient logs a symptom and it appears on the dashboard', async ({ page }) => {
  await signIn(page, 'patient');

  await page.goto('/patient/record');
  await expect(page.getByRole('heading', { name: 'Record a symptom' })).toBeVisible();

  const description = `e2e sore throat ${Date.now()}`;
  await page.locator('#description').fill(description);
  await page.locator('#severity').fill('4');
  await page.getByRole('button', { name: 'Save symptom' }).click();

  // The saved panel echoes exactly what was stored.
  await expect(page.getByRole('status').first()).toContainText(description);

  await page.goto('/patient');
  await expect(page.getByText('Total entries')).toBeVisible();
  await expect(page.getByText(description).first()).toBeVisible();
});

test('the dashboard warns when an entry mentions a warning sign', async ({ page }) => {
  await signIn(page, 'patient');

  await page.goto('/patient/record');
  await page.locator('#description').fill(`chest pain e2e ${Date.now()}`);
  await page.locator('#severity').fill('8');
  await page.getByRole('button', { name: 'Save symptom' }).click();
  await expect(page.getByRole('status').first()).toBeVisible();

  // The rule reads the patient's own words, so the banner is on the dashboard.
  await page.goto('/patient');
  const banner = page.getByRole('alert').first();
  await expect(banner).toContainText(/warning sign/i);
  await expect(banner).toContainText(/emergency/i);
});

test('the insights page shows the counts, and the analysis says it was updated', async ({ page }) => {
  await signIn(page, 'patient');
  await page.goto('/patient/insights');

  await expect(page.getByRole('heading', { name: 'Insights' })).toBeVisible();
  await expect(page.getByText('Symptom frequency')).toBeVisible();
  await expect(page.getByText('Severity distribution')).toBeVisible();
  await expect(page.getByText('Repeated symptoms')).toBeVisible();

  await page.getByRole('button', { name: 'Run analysis' }).click();
  // The model is deterministic, so the confirmation is what proves the run.
  await expect(page.getByRole('status')).toContainText(/Analysis updated/i);
  await expect(page.getByRole('status')).toContainText(/deterministic/i);
});

test('the record form refuses an entry with no severity', async ({ page }) => {
  await signIn(page, 'patient');
  await page.goto('/patient/record');

  await page.locator('#description').fill('Only a description');
  await page.getByRole('button', { name: 'Save symptom' }).click();
  await expect(page.getByRole('heading', { name: 'Record a symptom' })).toBeVisible();
  await expect(page.getByText(/Enter a severity/)).toBeVisible();
});

test('a new patient sees a first step, not a page of zeros', async ({ page }) => {
  const email = uniqueEmail('empty.state');
  await page.goto('/register');
  await page.locator('#full_name').fill('E2E Empty Patient');
  await page.locator('#email').fill(email);
  await page.locator('#date_of_birth').fill('1999-04-12');
  await page.locator('#gender').selectOption({ label: 'Prefer not to say' });
  await page.locator('#password').fill('Password123');
  await page.locator('#confirm_password').fill('Password123');
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByTestId('patient-id')).toHaveText(/HT-P-/);

  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill('Password123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/patient');

  await expect(page.getByText('Start with one symptom')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Record your first symptom' })).toBeVisible();
});
