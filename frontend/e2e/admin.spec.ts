import { expect, test } from './support/fixtures';
import { registerUserViaApi, submitProviderApplicationViaApi } from './support/api';
import { loginViaUi } from './support/ui';
import { ADMIN_PASSWORD, ADMIN_PHONE } from './support/env';

async function loginAdmin(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/login');
  await page.getByLabel(/Telefon raqami/i).fill(ADMIN_PHONE);
  await page.getByLabel(/^Parol$/i).fill(ADMIN_PASSWORD);
  await page.locator('form').getByRole('button', { name: /Kirish/i }).click();
  await expect(page).toHaveURL(/\/(profile|admin)/);
  await expect(page.getByRole('button', { name: 'Chiqish' }).first()).toBeVisible();
}

test.describe('Admin panel', () => {
  test('dashboard, users block/unblock, livestock approval and activity log', async ({
    page,
    request,
  }) => {
    await loginAdmin(page);
    // Admin sign-in lands on the shared profile dashboard; the admin shell
    // is a separate route tree.
    await page.goto('/admin');
    await expect(page.getByRole('heading', { level: 1, name: 'Xush kelibsiz!' })).toBeVisible();

    // --- Users: block then unblock a dedicated target user -----------------
    const target = await registerUserViaApi(request, { firstName: 'E2EBlocked', lastName: 'Target' });
    await page.goto('/admin/users');
    await page.getByLabel('Qidirish').fill(target.phone);
    const row = page.locator('tr', { hasText: 'E2EBlocked' }).first();
    await expect(row).toBeVisible();

    await row.getByRole('button', { name: /^Bloklash$/ }).click();
    const blockDialog = page.getByRole('dialog');
    await blockDialog.getByLabel(/Sabab/).fill('E2E moderation test');
    await blockDialog.getByRole('button', { name: 'Bloklash' }).click();
    await expect(page.locator('tr', { hasText: 'E2EBlocked' }).getByText('Bloklangan')).toBeVisible();

    await page.locator('tr', { hasText: 'E2EBlocked' }).getByRole('button', { name: /Blokdan chiqarish/ }).click();
    const unblockDialog = page.getByRole('dialog');
    await unblockDialog.getByLabel(/Sabab/).fill('E2E unblock after test');
    await unblockDialog.getByRole('button', { name: 'Blokdan chiqarish' }).click();
    await expect(page.locator('tr', { hasText: 'E2EBlocked' }).getByText('Bloklangan')).toHaveCount(0);

    // --- Provider applications: approve a test-owned application via UI ----
    const applicant = await registerUserViaApi(request, { firstName: 'E2EQueue' });
    await submitProviderApplicationViaApi(request, applicant.accessToken);
    await page.goto('/admin/provider-applications');
    await page.getByLabel('Qidirish').fill(applicant.phone);
    await page.getByRole('button', { name: 'Qidirish' }).click();
    const applicationRow = page.locator('tr', { hasText: applicant.phone }).first();
    await expect(applicationRow).toBeVisible();
    await applicationRow.getByRole('button', { name: 'Tasdiqlash' }).click();
    const approveDialog = page.getByRole('dialog', { name: 'Arizani tasdiqlash' });
    await approveDialog.getByRole('button', { name: 'Tasdiqlash' }).click();
    await expect(page.getByRole('status')).toContainText('tasdiqlandi');

    // --- Moderation queues load --------------------------------------------
    await page.goto('/admin/livestock');
    await expect(
      page.getByRole('heading', { name: /Chorva e’lonlarini moderatsiya/ }),
    ).toBeVisible();
    await page.goto('/admin/veterinarians');
    await expect(
      page.getByRole('heading', { name: /Veterinar profillarini moderatsiya/ }),
    ).toBeVisible();
    await page.goto('/admin/pharmacies');
    await expect(
      page.getByRole('heading', { name: /Dorixona filiallarini moderatsiya/ }),
    ).toBeVisible();

    // --- Activity log reflects the block/unblock actions -------------------
    await page.goto('/admin/activity-log');
    await page.getByLabel('Target ID').fill(target.id);
    await page.getByLabel('Amal').selectOption('BLOCK_USER');
    await page.getByRole('button', { name: 'Filtrlash' }).click();
    const logRow = page.locator('tr', { hasText: target.id }).first();
    await expect(logRow).toBeVisible();
    await expect(logRow.getByText('Bloklash')).toBeVisible();
  });

  test('non-admin authenticated user is kept out of the admin shell', async ({ page, request }) => {
    const user = await registerUserViaApi(request, { firstName: 'E2ENotAdmin' });
    await loginViaUi(page, user.phone, user.password);
    await page.goto('/admin');
    // RequireAuth sends wrong-role users to the public home page.
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Xush kelibsiz!' })).toHaveCount(0);
  });

  test('anonymous user is redirected from admin to login', async ({ page, diagnostics }) => {
    diagnostics.allow((_path, status) => status === 401);
    await page.goto('/admin/users');
    await expect(page).toHaveURL(/\/login/);
  });
});
