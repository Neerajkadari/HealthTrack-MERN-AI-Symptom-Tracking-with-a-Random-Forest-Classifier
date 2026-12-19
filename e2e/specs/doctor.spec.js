/**
 * e2e/specs/doctor.spec.js
 * -----------------------------------------------------------------------------
 * Purpose: the clinic side. A doctor sees every patient, opens one record, runs
 * the model, and reads the model page that states its own limits.
 */

const { test, expect } = require('@playwright/test');
const { signIn } = require('../helpers');

test('a doctor sees the patient list and opens one record', async ({ page }) => {
  await signIn(page, 'doctor');

  await page.getByRole('link', { name: 'Patients' }).click();
  await expect(page.getByRole('heading', { name: 'Patients', exact: true })).toBeVisible();

  // The seeded demo data: six patients, so the table has rows and a known name.
  const rows = page.locator('table.table tbody tr');
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeGreaterThanOrEqual(5);

  await page.getByRole('link', { name: 'Asha Demo' }).click();
  await expect(page.getByRole('heading', { name: 'Asha Demo' })).toBeVisible();
  await expect(page.getByText('Severity trend')).toBeVisible();
  await expect(page.getByText('Entries', { exact: true }).first()).toBeVisible();
});

test('a doctor can run the model on a patient record', async ({ page }) => {
  await signIn(page, 'doctor');
  await page.goto('/clinic/patients');
  await page.getByRole('link', { name: 'Asha Demo' }).click();
  await expect(page.getByRole('heading', { name: 'Asha Demo' })).toBeVisible();

  const runButton = page.getByRole('button', { name: 'Run analysis' }).first();
  await runButton.click();

  // A result card names a condition and says what the score means.
  await expect(page.locator('.assessment-condition')).toBeVisible();
  await expect(page.getByText(/of trees/).first()).toBeVisible();
});

test('the patient search filters the list', async ({ page }) => {
  await signIn(page, 'doctor');
  await page.goto('/clinic/patients');

  await page.getByLabel('Search patients').fill('Chloe');
  // The search is debounced and written to the URL, so wait for the row set to
  // settle rather than for a fixed delay.
  await expect(page).toHaveURL(/q=Chloe/);
  await expect(page.locator('table.table tbody tr')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Chloe Example' })).toBeVisible();
});

test('the model page states the version, the accuracy and the limits', async ({ page }) => {
  await signIn(page, 'doctor');
  await page.goto('/clinic/model');

  await expect(page.getByRole('heading', { name: 'About the AI/ML component' })).toBeVisible();
  await expect(page.getByText(/healthtrack-js-rf/).first()).toBeVisible();
  await expect(page.getByText('Held-aside accuracy')).toBeVisible();
  await expect(page.getByText('What it cannot do')).toBeVisible();
  await expect(page.getByText(/not a calibrated probability/i).first()).toBeVisible();
});
