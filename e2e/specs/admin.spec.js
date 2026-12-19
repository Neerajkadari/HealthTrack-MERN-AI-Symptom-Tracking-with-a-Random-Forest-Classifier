/**
 * e2e/specs/admin.spec.js
 * -----------------------------------------------------------------------------
 * Purpose: account management and the audit trail.
 *
 * The test creates its own doctor, so it never depends on an account another run
 * created, and it switches that account off and back on again: the whole point of
 * the admin portal is that switching an account off actually stops a sign-in.
 */

const { test, expect } = require('@playwright/test');
const { signIn, signOut, uniqueEmail } = require('../helpers');

test('an admin creates a doctor, switches the account off and on again', async ({ page }) => {
  const email = uniqueEmail('e2e.doctor');
  const fullName = 'E2E Doctor Account';

  await signIn(page, 'admin');
  await page.goto('/admin/accounts');

  // Create the account.
  await page.getByRole('button', { name: 'Create staff account' }).click();
  await page.locator('#new-role').selectOption('doctor');
  await page.locator('#new-name').fill(fullName);
  await page.locator('#new-email').fill(email);
  await page.locator('#new-password').fill('Doctor1234');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByText(`${fullName} can now sign in as a doctor with ${email}.`)).toBeVisible();

  // It is in the Doctors tab.
  await page.getByRole('button', { name: 'Doctors', exact: true }).click();
  const row = page.locator('table.table tbody tr', { hasText: email });
  await expect(row).toBeVisible();
  await expect(row.getByText('Active')).toBeVisible();

  // Switch it off.
  await row.getByRole('button', { name: 'Switch off' }).click();
  await expect(page.getByText(`${fullName} is now switched off.`)).toBeVisible();
  await expect(row.getByText('Switched off')).toBeVisible();

  // A switched-off account cannot sign in.
  await signOut(page);
  await page.locator('#email').fill(email);
  await page.locator('#password').fill('Doctor1234');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(/deactivated/i)).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);

  // Switch it back on, and now the same credentials work.
  await signIn(page, 'admin');
  await page.goto('/admin/accounts?role=doctor');
  const rowAgain = page.locator('table.table tbody tr', { hasText: email });
  await rowAgain.getByRole('button', { name: 'Switch on' }).click();
  await expect(page.getByText(`${fullName} is now active.`)).toBeVisible();

  await signOut(page);
  await page.locator('#email').fill(email);
  await page.locator('#password').fill('Doctor1234');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/clinic/overview');
  await expect(page.getByRole('heading', { name: 'Clinic overview' })).toBeVisible();
});

test('the audit log records the admin actions', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/admin/audit');

  await expect(page.getByRole('heading', { name: 'Audit log' })).toBeVisible();

  // The seeded demo data comes with history, so the log is not empty.
  await expect(page.locator('table.table tbody tr').first()).toBeVisible();

  // Filter to the admin actions; the box is a prefix filter on the action name.
  await page.getByPlaceholder('Action starts with… e.g. auth. or admin.').fill('admin.');
  await expect(page).toHaveURL(/action=admin\./);
  await expect(page.locator('table.table tbody tr').first()).toBeVisible();
  await expect(page.locator('table.table tbody tr td code').first()).toHaveText(/^admin\./);
});

test('an admin cannot switch their own account off', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/admin/accounts?role=admin');

  // The guard is deliberate: an admin who switches themselves off would need
  // another admin to let them back in.
  const row = page.locator('table.table tbody tr', { hasText: 'admin@healthtrack.demo' });
  await expect(row.getByRole('button', { name: 'Switch off' })).toBeDisabled();
});
