/**
 * e2e/specs/mobile.spec.js
 * -----------------------------------------------------------------------------
 * Purpose: the clinic side on a phone. The requirement is that a doctor can use
 * these pages at 390 px wide without the layout overflowing sideways.
 *
 * The check is deliberately about the page, not about pixels: no element may push
 * the document wider than the viewport. Tables are allowed to scroll inside their
 * own card; the page itself must not.
 */

const { test, expect } = require('@playwright/test');
const { signIn } = require('../helpers');

const PHONE = { width: 390, height: 844 };

/** True when nothing on the page makes the document wider than the screen. */
async function noSidewaysScroll(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
}

test.use({ viewport: PHONE });

test('the clinic overview fits a phone screen', async ({ page }) => {
  await signIn(page, 'doctor');
  await expect(page.getByRole('heading', { name: 'Clinic overview' })).toBeVisible();
  expect(await noSidewaysScroll(page)).toBe(true);
  // The navigation is still reachable: it becomes a wrapped row above the content.
  await expect(page.locator('.nav').getByRole('link', { name: 'Patients' })).toBeVisible();
});

test('the patient list fits a phone screen and still opens a record', async ({ page }) => {
  await signIn(page, 'doctor');
  await page.goto('/clinic/patients');
  await expect(page.getByRole('heading', { name: 'Patients', exact: true })).toBeVisible();
  expect(await noSidewaysScroll(page)).toBe(true);

  await page.getByRole('link', { name: 'Asha Demo' }).click();
  await expect(page.getByRole('heading', { name: 'Asha Demo' })).toBeVisible();
  expect(await noSidewaysScroll(page)).toBe(true);
});

test('the admin accounts page fits a phone screen', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/admin/accounts');
  await expect(page.getByRole('heading', { name: 'Accounts', exact: true }).first()).toBeVisible();
  expect(await noSidewaysScroll(page)).toBe(true);
});
