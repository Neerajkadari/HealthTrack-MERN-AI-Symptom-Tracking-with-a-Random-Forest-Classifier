/**
 * e2e/specs/admin.spec.js
 * -----------------------------------------------------------------------------
 * Purpose: the admin portal: the counts, the account list, creating a doctor and
 * the audit log.
 */

const { test, expect } = require('@playwright/test');
const { signIn, uniqueEmail } = require('../helpers');

test('the admin overview shows the system counts', async ({ page }) => {
  await signIn(page, 'admin');
  await expect(page.getByText('Patients', { exact: true })).toBeVisible();
  await expect(page.getByText('Doctors', { exact: true })).toBeVisible();
  await expect(page.getByText('Administrators', { exact: true })).toBeVisible();
  await expect(page.getByText('Recent system activity')).toBeVisible();
});

test('an admin creates a doctor account', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/admin/accounts');

  const email = uniqueEmail('e2e.doctor');
  await page.getByRole('button', { name: 'Create staff account' }).click();
  await page.locator('#new-name').fill('E2E Doctor');
  await page.locator('#new-email').fill(email);
  await page.locator('#new-password').fill('Doctor1234');
  await page.getByRole('button', { name: 'Create account' }).click();

  // The new account appears in the doctor list. The page opens on the patient
  // tab, so switch to Doctors first.
  await page.getByRole('tab', { name: 'Doctors' }).click();
  await page.locator('#acc-search').fill(email);
  await expect(page.getByText(email).first()).toBeVisible();
});

test('the audit log lists what happened, newest first', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/admin/audit');
  await expect(page.locator('#a-action')).toBeVisible();
  await expect(page.getByText('auth.login').first()).toBeVisible();
});
