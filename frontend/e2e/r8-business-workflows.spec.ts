import { expect, test, type Page } from './support/fixtures';
import {
  adminToken,
  createBranchViaApi,
  createListingViaApi,
  firstRegionAndDistrict,
  loginViaApi,
  makeProviderViaApi,
  registerUserViaApi,
  type ApiUser,
} from './support/api';
import { loginViaUi, selectRegionAndDistrict } from './support/ui';
import { API_BASE_URL, ADMIN_PASSWORD, ADMIN_PHONE, uniqueName, uniqueTitle } from './support/env';

const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

async function loginAsAdmin(page: Page, redirect = '/admin/livestock'): Promise<void> {
  await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`);
  await page.getByLabel(/Telefon raqami/i).fill(ADMIN_PHONE);
  await page.getByLabel(/^Parol$/i).fill(ADMIN_PASSWORD);
  await page.locator('form').getByRole('button', { name: /Kirish/i }).click();
  await expect(page).toHaveURL(new RegExp(redirect.replace('/', '\\/')));
}

async function openNotifications(page: Page) {
  await page.getByRole('button', { name: /Bildirishnomalar/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Bildirishnomalar' });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function createListingThroughUi(
  page: Page,
  title: string,
): Promise<void> {
  await page.goto('/profile/listings/new');
  await page.getByLabel(/Sarlavha/).fill(title);
  await page.getByLabel(/Tavsif/).fill('R8 E2E tavsifi');
  await page.getByLabel(/Soni/).fill('2');
  await page.getByLabel(/Narx/).fill('1500000');
  await selectRegionAndDistrict(page);
  await page.getByRole('button', { name: /E’lon yaratish/ }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Chorva rasmlari' })).toBeVisible();
  await page.locator('input[type="file"]').first().setInputFiles({
    name: 'r8-cow.png',
    mimeType: 'image/png',
    buffer: PNG_BYTES,
  });
  await expect(page.getByText('Rasmlar (1/5)')).toBeVisible();
  await page.getByRole('button', { name: 'Yakunlash' }).click();
}

async function resolveOwnListingId(request: Parameters<typeof loginViaApi>[0], owner: ApiUser, title: string) {
  const me = await loginViaApi(request, owner.phone, owner.password);
  const response = await request.get(`${API_BASE_URL}/my/livestock?size=50`, {
    headers: authHeaders(me.accessToken),
  });
  expect(response.ok()).toBeTruthy();
  const body = (await response.json()) as { data: { items: { id: string; title: string }[] } };
  const item = body.data.items.find((row) => row.title === title);
  expect(item, `listing ${title} must be listed for its owner`).toBeTruthy();
  return { id: item!.id, token: me.accessToken };
}

test.describe('R8 business workflows', () => {
  test('livestock owner create/edit/sold and admin deactivate/delete/restore notify the owner', async ({
    browser,
    request,
  }) => {
    const owner = await registerUserViaApi(request, { firstName: 'R8Owner' });
    const adminTok = await adminToken(request);
    const ownerContext = await browser.newContext();
    const ownerPage = await ownerContext.newPage();
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    try {
      await loginViaUi(ownerPage, owner.phone, owner.password);

      // 1-3: create through the real UI, then find it in the owner profile.
      const title = uniqueTitle('R8Chorva');
      await createListingThroughUi(ownerPage, title);
      await ownerPage.goto('/profile/listings');
      const ownerCard = ownerPage.locator('article', { hasText: title }).first();
      await expect(ownerCard).toBeVisible();

      const { id } = await resolveOwnListingId(request, owner, title);

      // 4: edit through the owner UI.
      const editedTitle = `${title}Yangi`;
      await ownerPage.goto(`/profile/listings/${id}/edit`);
      await ownerPage.getByLabel(/Sarlavha/).fill(editedTitle);
      await ownerPage.getByRole('button', { name: 'Saqlash' }).click();
      await ownerPage.goto('/profile/listings');
      await expect(ownerPage.getByText(editedTitle)).toBeVisible();

      // 5: SOLD has no owner UI control yet, so it is performed through the API.
      const me = await loginViaApi(request, owner.phone, owner.password);
      const sold = await request.patch(`${API_BASE_URL}/my/livestock/${id}/status`, {
        headers: authHeaders(me.accessToken),
        data: { listingStatus: 'SOLD' },
      });
      expect(sold.ok()).toBeTruthy();
      await ownerPage.reload();
      await expect(ownerPage.locator('article', { hasText: editedTitle }).first())
        .toContainText('Sotildi');

      // Re-activate so the admin UI exposes its deactivate action next.
      const reactivated = await request.patch(`${API_BASE_URL}/my/livestock/${id}/status`, {
        headers: authHeaders(me.accessToken),
        data: { listingStatus: 'ACTIVE' },
      });
      expect(reactivated.ok()).toBeTruthy();

      // Owner sees CREATED + SOLD notifications in the bell.
      let dialog = await openNotifications(ownerPage);
      await expect(dialog.getByText('E’lon moderatsiyaga yuborildi')).toBeVisible();
      await expect(dialog.getByText('E’lon sotildi deb belgilandi')).toBeVisible();
      await expect(ownerPage.getByTestId('notification-badge')).toBeVisible();

      // 6-8: admin deactivates and soft-deletes through the admin UI.
      await loginAsAdmin(adminPage);
      const adminCard = adminPage.locator('article', { hasText: editedTitle }).first();
      await expect(adminCard).toBeVisible();
      await adminCard.getByRole('button', { name: 'Batafsil' }).click();
      await adminCard.getByRole('button', { name: 'Nofaol qilish' }).click();
      await adminPage.getByRole('dialog').getByRole('button', { name: 'Nofaol qilish' }).click();
      await expect(adminPage.getByText('E’lon nofaol qilindi.').first()).toBeVisible();

      await adminCard.getByRole('button', { name: 'O‘chirish' }).click();
      await adminPage.getByRole('dialog').getByRole('button', { name: 'O‘chirish' }).click();
      await expect(adminPage.getByText('E’lon o‘chirildi.').first()).toBeVisible();

      // 9: deleted filter finds it again.
      await adminPage.getByRole('button', { name: 'O‘chirilganlar' }).click();
      const deletedCard = adminPage.locator('article', { hasText: editedTitle }).first();
      await expect(deletedCard).toBeVisible();

      // 10: restore.
      await deletedCard.getByRole('button', { name: 'Batafsil' }).click();
      await deletedCard.getByRole('button', { name: 'Tiklash' }).click();
      await adminPage.getByRole('dialog').getByRole('button', { name: 'Tiklash' }).click();
      await expect.poll(async () => {
        const response = await request.get(`${API_BASE_URL}/admin/livestock/${id}`, {
          headers: authHeaders(adminTok),
        });
        if (!response.ok()) return `HTTP ${response.status()}`;
        const body = (await response.json()) as { data: { deletedAt: string | null } };
        return body.data.deletedAt;
      }).toBeNull();

      // 11: owner receives the admin notifications.
      await ownerPage.reload();
      dialog = await openNotifications(ownerPage);
      await expect(dialog.getByText('E’lon nofaol qilindi')).toBeVisible();
      await expect(dialog.getByText('E’lon o‘chirildi')).toBeVisible();
      await expect(dialog.getByText('E’lon tiklandi')).toBeVisible();

      // Opening a notification navigates to an internal route and marks it read.
      const restoredRow = dialog.getByTestId('notification-item')
        .filter({ hasText: 'E’lon tiklandi' }).first();
      await restoredRow.getByRole('button', { name: 'Ochish' }).click();
      await expect(ownerPage).toHaveURL(new RegExp(`/profile/listings/${id}`));

      // Mark all as read clears the unread badge.
      await ownerPage.reload();
      dialog = await openNotifications(ownerPage);
      await dialog.getByRole('button', { name: /Barchasini o‘qilgan deb belgilash/ }).click();
      await expect(ownerPage.getByTestId('notification-badge')).toHaveCount(0);
    } finally {
      await ownerContext.close();
      await adminContext.close();
    }
  });

  test('pharmacy provider create/update, admin approval, public catalog and notifications', async ({
    browser,
    request,
  }) => {
    const adminTok = await adminToken(request);
    const provider = await makeProviderViaApi(request, adminTok);
    const providerContext = await browser.newContext();
    const providerPage = await providerContext.newPage();
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    try {
      await loginViaUi(providerPage, provider.phone, provider.password);
      const branchName = uniqueName('R8Pharm');
      await providerPage.goto('/provider/pharmacies');
      await providerPage.getByRole('button', { name: 'Filial yaratish' }).first().click();
      await providerPage.getByLabel('Dorixona nomi').fill(branchName);
      await providerPage.getByLabel(/Telefon/).fill('+998901234567');
      await providerPage.getByLabel(/Tavsif/).fill('R8 pharmacy branch');
      await selectRegionAndDistrict(providerPage);
      await providerPage.getByLabel(/Manzil/).fill('R8 address');
      await providerPage.getByLabel(/Ish vaqti/).fill('08:00-20:00');
      await providerPage.getByRole('button', { name: 'Filial yaratish' }).last().click();
      await expect(providerPage.getByText(branchName)).toBeVisible();

      // Provider receives CREATED notification.
      let dialog = await openNotifications(providerPage);
      await expect(dialog.getByText('Dorixona filiali moderatsiyaga yuborildi')).toBeVisible();

      // Update through the provider UI.
      const updatedName = `${branchName}Y`;
      await providerPage.getByRole('button', { name: 'Tahrirlash' }).first().click();
      await providerPage.getByLabel('Dorixona nomi').fill(updatedName);
      await providerPage.getByRole('button', { name: 'Saqlash' }).click();
      await expect(providerPage.getByText(updatedName)).toBeVisible();

      const providerAuth = await loginViaApi(request, provider.phone, provider.password);
      const providerList = await request.get(`${API_BASE_URL}/provider/pharmacies`, {
        headers: authHeaders(providerAuth.accessToken),
      });
      const providerBody = (await providerList.json()) as {
        data: { items: { id: string; name: string }[] };
      };
      const branchId = providerBody.data.items.find((row) => row.name === updatedName)?.id;
      expect(branchId).toBeTruthy();

      // Admin approves through the UI.
      await loginAsAdmin(adminPage, '/admin/pharmacies');
      const adminCard = adminPage
        .getByText(updatedName)
        .first()
        .locator('xpath=ancestor::div[contains(@class,"rounded-xl")][1]');
      await expect(adminCard).toBeVisible();
      await adminCard.getByRole('button', { name: 'Batafsil' }).click();
      await adminCard.getByRole('button', { name: 'Tasdiqlash' }).click();
      await adminPage.getByRole('dialog').getByRole('button', { name: 'Tasdiqlash' }).click();
      await expect.poll(async () => {
        const response = await request.get(`${API_BASE_URL}/admin/pharmacies/${branchId}`, {
          headers: authHeaders(adminTok),
        });
        if (!response.ok()) return `HTTP ${response.status()}`;
        const body = (await response.json()) as { data: { approvalStatus: string } };
        return body.data.approvalStatus;
      }).toBe('APPROVED');

      // Public catalog shows the approved, active branch.
      const guestContext = await browser.newContext();
      const guest = await guestContext.newPage();
      try {
        await guest.goto('/pharmacies');
        await guest.getByLabel('Dorixona nomi').fill(updatedName);
        await guest.getByRole('button', { name: 'Qidirish' }).click();
        await expect(guest.getByText(updatedName)).toBeVisible();
      } finally {
        await guestContext.close();
      }

      // Provider receives the approval notification.
      await providerPage.reload();
      dialog = await openNotifications(providerPage);
      await expect(dialog.getByText('Dorixona filiali tasdiqlandi')).toBeVisible();
    } finally {
      await providerContext.close();
      await adminContext.close();
    }
  });

  test('ownership, role and notification IDOR boundaries are enforced', async ({ request }) => {
    const adminTok = await adminToken(request);
    const owner = await registerUserViaApi(request);
    const other = await registerUserViaApi(request);
    const listingId = await createListingViaApi(request, owner, uniqueTitle('R8IDOR'));

    const foreignPatch = await request.patch(`${API_BASE_URL}/my/livestock/${listingId}/status`, {
      headers: authHeaders(other.accessToken),
      data: { listingStatus: 'SOLD' },
    });
    expect(foreignPatch.status()).toBe(404);
    const foreignDelete = await request.delete(`${API_BASE_URL}/my/livestock/${listingId}`, {
      headers: authHeaders(other.accessToken),
    });
    expect(foreignDelete.status()).toBe(404);
    const userOnAdmin = await request.post(`${API_BASE_URL}/admin/livestock/${listingId}/approve`, {
      headers: authHeaders(owner.accessToken),
      data: {},
    });
    expect(userOnAdmin.status()).toBe(403);

    // Notification IDOR: another user cannot see or mark the notification.
    const ownerNotes = await request.get(`${API_BASE_URL}/notifications`, {
      headers: authHeaders(owner.accessToken),
    });
    const ownerNotesBody = (await ownerNotes.json()) as {
      data: { items: { id: number; actionUrl: string | null }[] };
    };
    expect(ownerNotesBody.data.items.length).toBeGreaterThan(0);
    const note = ownerNotesBody.data.items[0]!;
    expect(note.actionUrl === null || note.actionUrl.startsWith('/')).toBeTruthy();
    expect(note.actionUrl ?? '').not.toContain('javascript:');
    const otherNotes = await request.get(`${API_BASE_URL}/notifications`, {
      headers: authHeaders(other.accessToken),
    });
    const otherNotesBody = (await otherNotes.json()) as { data: { items: { id: number }[] } };
    expect(otherNotesBody.data.items.map((item) => item.id)).not.toContain(note.id);
    const foreignMark = await request.post(`${API_BASE_URL}/notifications/${note.id}/read`, {
      headers: authHeaders(other.accessToken),
    });
    expect(foreignMark.status()).toBe(404);

    // Provider cannot modify another provider's branch.
    const p1 = await makeProviderViaApi(request, adminTok);
    const p2 = await makeProviderViaApi(request, adminTok);
    const branchId = await createBranchViaApi(request, p1, uniqueName('R8Branch'));
    const { regionId, districtId } = await firstRegionAndDistrict(request, p2.accessToken);
    const foreignBranchUpdate = await request.put(`${API_BASE_URL}/provider/pharmacies/${branchId}`, {
      headers: authHeaders(p2.accessToken),
      data: {
        name: 'Hijacked branch',
        description: 'should not happen',
        phone: '+998901234567',
        regionId,
        districtId,
        address: 'R8 address',
        workingHours: '08:00-20:00',
      },
    });
    expect(foreignBranchUpdate.status()).toBe(404);
  });
});
