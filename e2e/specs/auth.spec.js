/**
 * e2e/specs/auth.spec.js
 * -----------------------------------------------------------------------------
 * Purpose: the front door. Each of the three roles signs in and lands in its own
 * portal, a wrong password is refused, a patient cannot open the clinic, and
 * signing out returns to the form.
 */

const { test, expect } = require('@playwright/test');
const { signIn, signOut, uniqueEmail } = require('../helpers');

test('a patient signs in and lands on their dashboard', async ({ page }) => {
  await signIn(page, 'patient');

  await expect(page.getByRole('heading', { name: 'Welcome back, Asha' })).toBeVisible();
  await expect(page.getByText('Your patient ID')).toBeVisible();
  // The sidebar is the patient menu, not the clinic's. (The dashboard also links
  // to "Record a symptom", so the check is scoped to the navigation.)
  await expect(page.locator('.nav').getByRole('link', { name: 'Record a symptom' })).toBeVisible();
  await expect(page.locator('.nav').getByRole('link', { name: 'Overview' })).toHaveCount(0);
});

test('a doctor signs in and lands on the clinic overview', async ({ page }) => {
  await signIn(page, 'doctor');

  await expect(page.getByRole('heading', { name: 'Clinic overview' })).toBeVisible();
  await expect(page.locator('.nav').getByRole('link', { name: 'Patients' })).toBeVisible();
  await expect(page.locator('.nav').getByRole('link', { name: 'Model' })).toBeVisible();
});

test('an admin signs in and lands on the admin overview', async ({ page }) => {
  await signIn(page, 'admin');

  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await expect(page.locator('.nav').getByRole('link', { name: 'Accounts' })).toBeVisible();
  await expect(page.locator('.nav').getByRole('link', { name: 'Audit log' })).toBeVisible();
});

test('a wrong password is refused and nothing is signed in', async ({ page }) => {
  await page.goto('/login');
  // A throwaway email, so this failure cannot count against a demo account and
  // lock it out for the rest of the run.
  await page.locator('#email').fill(uniqueEmail('wrong.password'));
  await page.locator('#password').fill('NotThePassword1');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByText('Incorrect email or password.')).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test('a patient cannot open the clinic or the admin area', async ({ page }) => {
  await signIn(page, 'patient');

  await page.goto('/clinic/overview');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();

  await page.goto('/admin/accounts');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
});

test('signing out returns to the sign-in page and the session is gone', async ({ page }) => {
  await signIn(page, 'doctor');
  await signOut(page);

  // Going back to a protected page must bounce to the form, not show the record.
  await page.goto('/clinic/patients');
  await expect(page).toHaveURL(/\/login$/);
});
