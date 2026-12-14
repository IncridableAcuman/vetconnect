import { expect, test } from './support/fixtures';
import { registerUserViaApi } from './support/api';
import { loginViaUi } from './support/ui';
import { ADMIN_PASSWORD, ADMIN_PHONE, USER_PASSWORD } from './support/env';
import type { Page } from '@playwright/test';

async function loginAdmin(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByLabel(/Telefon raqami/i).fill(ADMIN_PHONE);
  await page.getByLabel(/^Parol$/i).fill(ADMIN_PASSWORD);
  await page.locator('form').getByRole('button', { name: /Kirish/i }).click();
  await expect(page).toHaveURL(/\/(profile|admin)/);
  await expect(page.getByRole('button', { name: 'Chiqish' }).first()).toBeVisible();
}

async function submitApplicationViaUi(page: Page, note: string): Promise<void> {
  await page.goto('/profile/provider-application');
  await page.getByLabel(/Ariza izohi/).fill(note);
  await page.getByRole('button', { name: 'Arizani yuborish' }).click();
  await expect(page.getByText('Ko‘rib chiqilmoqda').first()).toBeVisible();
}

/** Search the admin queue by the applicant's unique phone and return its row. */
async function findApplicationRow(adminPage: Page, phone: string) {
  await adminPage.goto('/admin/provider-applications');
  await adminPage.getByLabel('Qidirish').fill(phone);
  await adminPage.getByRole('button', { name: 'Qidirish' }).click();
  const row = adminPage.locator('tr', { hasText: phone }).first();
  await expect(row).toBeVisible();
  return row;
}

test.describe('Provider application', () => {
  test('user submits, admin approves, provider UI unlocks', async ({ page, browser, diagnostics }) => {
    // The freshly approved provider has no veterinary profile yet, so the
    // provider dashboard's profile lookup legitimately returns 404.
    diagnostics.allow((path, status) => path.endsWith('/provider/veterinary-profile/me') && status === 404);
    const user = await registerUserViaApi(page.context().request, {
      firstName: 'E2EProvOK',
      lastName: 'Applicant',
    });
    await loginViaUi(page, user.phone, USER_PASSWORD);
    await submitApplicationViaUi(page, 'E2E qoramollar veterinari, 6 yil tajriba.');

    // While pending, the submit form is replaced by the status view —
    // a duplicate pending application cannot be submitted from the UI.
    await expect(page.getByRole('button', { name: 'Arizani yuborish' })).toHaveCount(0);

    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    try {
      await loginAdmin(adminPage);
      const row = await findApplicationRow(adminPage, user.phone);

      // Detail drawer shows the submitted note and the applicant phone.
      await row.getByRole('button', { name: 'Batafsil' }).click();
      const dialog = adminPage.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(user.phone)).toBeVisible();
      await expect(dialog.getByText(/E2E qoramollar veterinari/)).toBeVisible();
      await dialog.getByRole('button', { name: 'Yopish' }).click();
      await expect(dialog).toHaveCount(0);

      await row.getByRole('button', { name: 'Tasdiqlash' }).click();
      const confirmDialog = adminPage.getByRole('dialog', { name: 'Arizani tasdiqlash' });
      await confirmDialog.getByRole('button', { name: 'Tasdiqlash' }).click();
      await expect(adminPage.getByRole('status')).toContainText('tasdiqlandi');
      await expect(
        adminPage.locator('tr', { hasText: user.phone }).getByText('Tasdiqlangan'),
      ).toBeVisible();
    } finally {
      await adminContext.close();
    }

    await page.goto('/profile/provider-application');
    await page.reload();
    console.log('NETSEQ1', JSON.stringify((diagnostics as any).network));
    console.log('COOKIES1', JSON.stringify(await page.context().cookies()));
    await expect(page.getByText('Tasdiqlangan').first()).toBeVisible();

    // PROVIDER-gated UI is now reachable (no redirect to public home/login).
    await page.goto('/provider/veterinary-profile');
    await expect(page).toHaveURL(/\/provider\/veterinary-profile/);
    await expect(page.getByRole('button', { name: 'Profil yaratish' })).toBeVisible();
  });

  test('admin rejects with a reason and the applicant sees status and reason', async ({
    page,
    browser,
  }) => {
    const user = await registerUserViaApi(page.context().request, {
      firstName: 'E2EProvNo',
      lastName: 'Applicant',
    });
    await loginViaUi(page, user.phone, USER_PASSWORD);
    await submitApplicationViaUi(page, 'E2E rad etiladigan ariza.');

    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    try {
      await loginAdmin(adminPage);
      const row = await findApplicationRow(adminPage, user.phone);
      await row.getByRole('button', { name: 'Rad etish' }).click();
      const rejectDialog = adminPage.getByRole('dialog', { name: 'Arizani rad etish' });
      await rejectDialog.getByLabel(/Rad etish sababi/).fill('Hujjatlar yetarli emas');
      await rejectDialog.getByRole('button', { name: 'Rad etish' }).click();
      await expect(adminPage.getByRole('status')).toContainText('rad etildi');
      await expect(
        adminPage.locator('tr', { hasText: user.phone }).getByText('Rad etilgan'),
      ).toBeVisible();
    } finally {
      await adminContext.close();
    }

    await page.goto('/profile/provider-application');
    await page.reload();
    await expect(page.getByText('Rad etilgan').first()).toBeVisible();
    await expect(page.getByText('Hujjatlar yetarli emas').first()).toBeVisible();
  });
});
