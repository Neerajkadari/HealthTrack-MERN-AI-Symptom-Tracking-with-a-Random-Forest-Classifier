/**
 * e2e/helpers.js
 * -----------------------------------------------------------------------------
 * Purpose: the few steps every browser test needs, in one place.
 *
 * The three demo accounts are the ones the sign-in page offers and the README
 * documents. They exist because the server seeds them.
 *
 * The routes are the ported client's: /patient, /doctor and /admin, one tree per
 * role, with no hash in the URL.
 */

const { expect } = require('@playwright/test');

const ACCOUNTS = {
  patient: { email: 'patient@healthtrack.demo', password: 'Patient1234', home: '/patient' },
  doctor: { email: 'doctor@healthtrack.demo', password: 'Doctor1234', home: '/doctor' },
  admin: { email: 'admin@healthtrack.demo', password: 'Admin1234', home: '/admin' },
};

/** Sign in through the form, the way a person does, and wait for the portal. */
async function signIn(page, role) {
  const account = ACCOUNTS[role];
  await page.goto('/login');
  await page.locator('#email').fill(account.email);
  await page.locator('#password').fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(`**${account.home}`);
  return account;
}

/** Sign out from the sidebar and land back on the sign-in page. */
async function signOut(page) {
  await page.getByRole('button', { name: 'Sign out' }).first().click();
  await page.waitForURL('**/login');
}

/** A unique email, so a run never collides with an account it created earlier. */
function uniqueEmail(prefix) {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 1000)}@example.com`;
}

module.exports = { ACCOUNTS, signIn, signOut, uniqueEmail, expect };
