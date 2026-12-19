/**
 * e2e/specs/doctor.spec.js
 * -----------------------------------------------------------------------------
 * Purpose: the doctor's side of the app: the clinic dashboard, the patient
 * directory with its filters, one patient's record, and the model page.
 */

const { test, expect } = require('@playwright/test');
const { signIn } = require('../helpers');

test('the clinic dashboard shows the numbers and the review queues', async ({ page }) => {
  await signIn(page, 'doctor');
  await expect(page.getByText('Registered patients')).toBeVisible();
  await expect(page.getByText('Needs review: high severity')).toBeVisible();
  await expect(page.getByText('Rule-based safety alerts')).toBeVisible();
});

test('the directory searches, filters and opens a patient record', async ({ page }) => {
  await signIn(page, 'doctor');
  await page.goto('/doctor/patients');
  await expect(page.locator('#search')).toBeVisible();

  // The status filter and the severity sort are part of this page.
  await expect(page.locator('#status')).toBeVisible();
  await page.locator('#sort').selectOption('severity');
  await expect(page.locator('table')).toBeVisible();

  await page.locator('#search').fill('Asha');
  await page.getByRole('link', { name: 'Asha Demo' }).click();
  await expect(page.getByRole('heading', { name: 'Asha Demo' })).toBeVisible();
  await expect(page.getByText(/Complete symptom history/)).toBeVisible();
});

test('a doctor can run the analysis for a patient and sees the confirmation', async ({ page }) => {
  await signIn(page, 'doctor');
  await page.goto('/doctor/patients');
  await page.getByRole('link', { name: 'Asha Demo' }).click();

  await page.getByRole('button', { name: 'Run analysis' }).click();
  // The confirmation panel sits in the card; the toast is a second status region.
  await expect(page.getByRole('status').filter({ hasText: 'Analysis updated' })).toContainText(/Analysis updated/i);
});

test('the model page states what the score is and is not', async ({ page }) => {
  await signIn(page, 'doctor');
  await page.goto('/doctor/model');
  await expect(page.getByRole('heading', { name: 'About the AI/ML component' })).toBeVisible();
  await expect(page.getByText('vote share, not a probability')).toBeVisible();
  await expect(page.getByText(/does not validate a prediction for a particular patient/i)).toBeVisible();
  await expect(page.getByText('Symptoms the model recognises')).toBeVisible();
});
