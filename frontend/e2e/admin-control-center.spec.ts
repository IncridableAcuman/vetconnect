import { expect, test } from './support/fixtures';
import { ADMIN_PASSWORD, ADMIN_PHONE } from './support/env';
import type { Page } from '@playwright/test';

/**
 * M07 admin control center: navigation, date filters and session controls.
 *
 * The existing admin.spec.ts covers the management workflows (users,
 * moderation, activity log) and responsive/smoke.spec.ts covers layout,
 * charts, sidebar collapse and the mobile drawer. This spec closes the
 * remaining gaps: analytics date filters, homepage navigation, profile /
 * settings navigation, sidebar preference persistence and logout.
 */

const SIDEBAR_PREFERENCE_KEY = 'vetconnect.admin.sidebar.collapsed';

async function loginAdmin(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByLabel(/Telefon raqami/i).fill(ADMIN_PHONE);
  await page.getByLabel(/^Parol$/i).fill(ADMIN_PASSWORD);
  await page.locator('form').getByRole('button', { name: /Kirish/i }).click();
  await expect(page).toHaveURL(/\/(profile|admin)/);
  await expect(page.getByRole('button', { name: 'Chiqish' }).first()).toBeVisible();
}

async function openAdminDashboard(page: Page): Promise<void> {
  await loginAdmin(page);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { level: 1, name: 'Xush kelibsiz!' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Davr filtri' })).toBeVisible();
}

test.describe('Admin control center', () => {
  test('date filters re-query analytics with the selected range', async ({ page }) => {
    const analyticsUrls: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/admin/dashboard/analytics')) analyticsUrls.push(request.url());
    });

    await openAdminDashboard(page);
    await expect.poll(() => analyticsUrls.length).toBeGreaterThan(0);

    const sevenDays = page.getByRole('button', { name: '7 kun' });
    await sevenDays.click();
    await expect(sevenDays).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: '30 kun' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    const from = await page.getByLabel('Dan').inputValue();
    const to = await page.getByLabel('Gacha').inputValue();
    await expect.poll(() => analyticsUrls.at(-1)).toContain(`from=${from}`);
    await expect.poll(() => analyticsUrls.at(-1)).toContain(`to=${to}`);

    // A custom "Dan" date also drives a new bounded request.
    const customFrom = new Date(`${to}T00:00:00Z`);
    customFrom.setUTCDate(customFrom.getUTCDate() - 3);
    const customFromValue = customFrom.toISOString().slice(0, 10);
    await page.getByLabel('Dan').fill(customFromValue);
    await expect.poll(() => analyticsUrls.at(-1)).toContain(`from=${customFromValue}`);
    await expect(page.getByRole('region', { name: "Foydalanuvchilar o'sishi" })).toBeVisible();
  });

  test('topbar and account menu return to the public homepage', async ({ page }) => {
    await openAdminDashboard(page);

    await page.getByRole('link', { name: 'Saytga qaytish' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('link', { name: 'Veterinarlar' }).first()).toBeVisible();

    await page.goto('/admin');
    await page.getByRole('button', { name: 'Admin profil menyusi' }).click();
    await page.getByRole('menuitem', { name: 'Return to Website' }).click();
    await expect(page).toHaveURL('/');
  });

  test('profile and settings are reachable from the account menu', async ({ page }) => {
    await openAdminDashboard(page);

    await page.getByRole('button', { name: 'Admin profil menyusi' }).click();
    await page.getByRole('menuitem', { name: 'My Profile' }).click();
    await expect(page).toHaveURL(/\/admin\/profile$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Mening profilim' })).toBeVisible();

    await page.getByRole('button', { name: 'Admin profil menyusi' }).click();
    await page.getByRole('menuitem', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/\/admin\/settings$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Sozlamalar' })).toBeVisible();

    // The sidebar exposes the same settings destination.
    await page.getByRole('link', { name: 'Overview' }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/\/admin\/settings$/);
  });

  test('sidebar collapse preference persists across reloads', async ({ page }) => {
    await openAdminDashboard(page);

    const toggle = page.getByRole('button', { name: 'Yon menyuni yig‘ish yoki ochish' });
    await toggle.click();
    await expect
      .poll(() => page.evaluate((key) => window.localStorage.getItem(key), SIDEBAR_PREFERENCE_KEY))
      .toBe('true');
    await expect(page.getByRole('button', { name: 'Menyuni ochish' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Xush kelibsiz!' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Menyuni ochish' })).toBeVisible();
    await expect
      .poll(() => page.evaluate((key) => window.localStorage.getItem(key), SIDEBAR_PREFERENCE_KEY))
      .toBe('true');

    await page.getByRole('button', { name: 'Menyuni ochish' }).click();
    await expect
      .poll(() => page.evaluate((key) => window.localStorage.getItem(key), SIDEBAR_PREFERENCE_KEY))
      .toBe('false');
    await expect(page.getByRole('navigation', { name: 'Admin bo‘limlari' })).toBeVisible();
  });

  test('logout ends the admin session and guards the admin shell', async ({
    page,
    diagnostics,
  }) => {
    // After logout the revoked refresh cookie is replayed by the SPA and is
    // correctly rejected; this is the expected post-logout outcome.
    diagnostics.allow((url, status) => url.endsWith('/auth/refresh') && status === 401);
    diagnostics.allow((url, status) => url.endsWith('/users/me') && status === 401);
    await openAdminDashboard(page);

    await page.getByRole('button', { name: 'Admin profil menyusi' }).click();
    await page.getByRole('menuitem', { name: 'Logout' }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/admin');
    await expect(page).toHaveURL(/\/login/);
  });
});
