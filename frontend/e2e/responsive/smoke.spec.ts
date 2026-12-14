import { expect, test } from '../support/fixtures';
import { request as apiRequest } from '@playwright/test';
import {
  adminToken,
  createListingViaApi,
  moderateListingViaApi,
  registerUserViaApi,
} from '../support/api';
import { loginViaUi, expectNoHorizontalOverflow } from '../support/ui';
import { ADMIN_PASSWORD, ADMIN_PHONE, uniqueTitle } from '../support/env';

/**
 * Responsive smoke suite — runs on 1440x900 (desktop project), 1024x768,
 * 768x1024 and 390x844. This is a smoke pass only: overflow, navigation,
 * labels and keyboard operability. It does NOT claim WCAG compliance.
 */
let approvedTitle = '';
let smokeUserPhone = '';
let smokeUserPassword = '';

test.beforeAll(async () => {
  const context = await apiRequest.newContext();
  try {
    const adminTok = await adminToken(context);
    const owner = await registerUserViaApi(context, { firstName: 'E2ESmoke' });
    smokeUserPhone = owner.phone;
    smokeUserPassword = owner.password;
    approvedTitle = uniqueTitle('E2ESmokeSigir');
    const listingId = await createListingViaApi(context, owner, approvedTitle);
    await moderateListingViaApi(context, adminTok, listingId, 'approve');
  } finally {
    await context.dispose();
  }
});

test.describe('Responsive smoke', () => {
  test('landing page loads without horizontal overflow', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Veterinarlar' }).first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('login and register forms expose labelled controls', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByLabel(/Telefon raqami/i)).toBeVisible();
    await expect(page.getByLabel(/^Parol$/i)).toBeVisible();
    await expect(page.locator('form').getByRole('button', { name: /Kirish/i })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.goto('/register');
    await expect(page.getByLabel(/Ism/i)).toBeVisible();
    await expect(page.getByLabel(/Familiya/i)).toBeVisible();
    await expect(page.getByLabel(/Parolni tasdiqlash/i)).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('login form is keyboard operable', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/Telefon raqami/i).click();
    await page.keyboard.type(smokeUserPhone);
    await page.keyboard.press('Tab');
    const focusedTag = await page.evaluate(() => document.activeElement?.tagName);
    expect(['INPUT', 'BUTTON', 'A']).toContain(focusedTag);
  });

  test('public catalogs load without overflow', async ({ page }) => {
    for (const path of ['/veterinarians', '/livestock', '/pharmacies']) {
      await page.goto(path);
      await expect(page.locator('h1').first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  });

  test('approved listing detail opens from the catalog', async ({ page }) => {
    await page.goto('/livestock');
    await page.getByPlaceholder('Qidirish…').first().fill(approvedTitle);
    await expect(page.getByText(approvedTitle)).toBeVisible();
    await page.getByRole('link', { name: "Ko'rish" }).first().click();
    await expect(page).toHaveURL(/\/livestock\//);
    await expect(page.getByText(approvedTitle).first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('profile dashboard loads without overflow', async ({ page }) => {
    await loginViaUi(page, smokeUserPhone, smokeUserPassword);
    await expectNoHorizontalOverflow(page);
  });

  test('admin dashboard loads without overflow', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/Telefon raqami/i).fill(ADMIN_PHONE);
    await page.getByLabel(/^Parol$/i).fill(ADMIN_PASSWORD);
    await page.locator('form').getByRole('button', { name: /Kirish/i }).click();
    await expect(page).toHaveURL(/\/profile/);
    await page.goto('/admin');
    // Right after sign-in the role guard can bounce once to /profile while
    // auth state settles; retry the navigation instead of asserting timing.
    await expect(async () => {
      if (new URL(page.url()).pathname !== '/admin') {
        await page.goto('/admin');
      }
      await expect(page).toHaveURL(/\/admin$/, { timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
    await expect(page.getByRole('heading', { level: 1, name: 'Xush kelibsiz!' })).toBeVisible();
    await expect(page.getByRole('region', { name: "Asosiy ko'rsatkichlar" })).toBeVisible();
    await expect(page.getByRole('region', { name: "Foydalanuvchilar o'sishi" })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Moderatsiya holati' })).toBeVisible();

    const width = page.viewportSize()?.width ?? 1440;
    if (width >= 1024) {
      const sidebarToggle = page.getByRole('button', {
        name: 'Yon menyuni yig‘ish yoki ochish',
      });
      await expect(sidebarToggle).toBeVisible();
      await sidebarToggle.click();
      await expect(page.getByRole('navigation', { name: 'Admin bo‘limlari' })).toBeVisible();
      await sidebarToggle.click();
    } else {
      await page.getByRole('button', { name: 'Menyuni ochish' }).click();
      await expect(page.getByRole('navigation', { name: 'Admin bo‘limlari' })).toBeVisible();
      await page.keyboard.press('Escape');
    }
    await expectNoHorizontalOverflow(page);
  });

  test('mobile navigation toggle works on narrow viewports', async ({ page }, testInfo) => {
    test.skip(
      (page.viewportSize()?.width ?? 1440) > 768,
      'mobile menu toggle is only rendered at mobile widths',
    );
    expect(testInfo.project.metadata).toBeDefined();
    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'Menyuni ochish' });
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(page.getByRole('link', { name: 'Veterinarlar' }).first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
