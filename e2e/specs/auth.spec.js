/**
 * e2e/specs/auth.spec.js
 * -----------------------------------------------------------------------------
 * Purpose: the front door. Each demo account reaches its own portal, a wrong
 * password is refused, a new patient can register, and the role boundary holds
 * when someone types another portal's URL.
 */

const { test, expect } = require('@playwright/test');
const { ACCOUNTS, signIn, signOut, uniqueEmail } = require('../helpers');

test('each demo account lands in its own portal', async ({ page }) => {
  for (const role of ['patient', 'doctor', 'admin']) {
    await signIn(page, role);
    await expect(page).toHaveURL(new RegExp(`${ACCOUNTS[role].home}$`));
    await signOut(page);
  }
});

test('a wrong password is refused with a readable message', async ({ page }) => {
  await page.goto('/login');
  await page.locator('#email').fill(ACCOUNTS.patient.email);
  await page.locator('#password').fill('NotThePassword1');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText(/incorrect|wrong|password/i);
  await expect(page).toHaveURL(/\/login/);
});

test('a patient cannot open the doctor portal', async ({ page }) => {
  await signIn(page, 'patient');
  await page.goto('/doctor');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
});

test('a new patient can register and is handed a patient ID', async ({ page }) => {
  const email = uniqueEmail('register');
  await page.goto('/register');
  await page.locator('#full_name').fill('E2E New Patient');
  await page.locator('#email').fill(email);
  await page.locator('#date_of_birth').fill('1999-04-12');
  await page.locator('#gender').selectOption({ label: 'Prefer not to say' });
  await page.locator('#password').fill('Password123');
  await page.locator('#confirm_password').fill('Password123');
  await page.getByRole('button', { name: 'Register' }).click();

  // The success panel shows the generated ID, which is what the person needs.
  await expect(page.getByTestId('patient-id')).toHaveText(/HT-P-/);

  // And that account can sign in.
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill('Password123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/patient');
});
