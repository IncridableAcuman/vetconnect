import { expect, test } from './support/fixtures';
import {
  adminToken,
  createListingViaApi,
  loginViaApi,
  moderateListingViaApi,
  registerUserViaApi,
} from './support/api';
import { loginViaUi, selectRegionAndDistrict } from './support/ui';
import { API_BASE_URL, uniqueTitle } from './support/env';

// Valid 1x1 transparent PNG so both the browser preview and the backend
// image validation see a real image.
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

function pngFile(name: string) {
  return { name, mimeType: 'image/png', buffer: PNG_BYTES };
}

test.describe('Livestock listings', () => {
  test('owner creates a listing with photos, admin approves, public sees it, SOLD hides it again', async ({
    page,
    browser,
    request,
  }) => {
    const adminTok = await adminToken(request);
    const owner = await registerUserViaApi(request, { firstName: 'E2EOwner' });
    await loginViaUi(page, owner.phone, owner.password);

    const title = uniqueTitle('E2ESigir');
    await page.goto('/profile/listings/new');
    await page.getByLabel(/Sarlavha/).fill(title);
    await page.getByLabel(/Tavsif/).fill('E2E sigir tavsifi');
    await page.getByLabel(/Soni/).fill('2');
    await page.getByLabel(/Narx/).fill('1500000');
    await selectRegionAndDistrict(page);
    await page.getByRole('button', { name: /E’lon yaratish/ }).click();

    // Photos step: upload two images and verify previews/counter.
    await expect(page.getByRole('heading', { level: 1, name: 'Chorva rasmlari' })).toBeVisible();
    await page.locator('input[type="file"]').first().setInputFiles([pngFile('cow-1.png'), pngFile('cow-2.png')]);
    await expect(page.getByText('Rasmlar (2/5)')).toBeVisible();
    await page.getByRole('button', { name: 'Yakunlash' }).click();

    // Owner view shows the pending moderation explanation.
    await page.goto('/profile/listings');
    const card = page.locator('article', { hasText: title }).first();
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: 'Ko‘rish' }).click();
    await expect(page).toHaveURL(/\/profile\/listings\//);
    await expect(page.getByText(/administrator ko‘rib chiqishi uchun navbatda/)).toBeVisible();

    // Resolve listing id for the API moderation setup step.
    const me = await loginViaApi(request, owner.phone, owner.password);
    const ownerList = await request.get(`${API_BASE_URL}/my/livestock`, {
      headers: { Authorization: `Bearer ${me.accessToken}` },
    });
    const ownerBody = (await ownerList.json()) as {
      data: { items: { id: string; title: string }[] };
    };
    const mine = ownerBody.data.items.find((item) => item.title === title);
    expect(mine, 'created listing must be listed for its owner').toBeTruthy();

    const guestContext = await browser.newContext();
    const guest = await guestContext.newPage();
    try {
      // Pending: not in the public catalog.
      await guest.goto('/livestock');
      await guest.getByPlaceholder('Qidirish…').first().fill(title);
      await expect(guest.getByText(title)).toHaveCount(0);

      await moderateListingViaApi(request, adminTok, mine!.id, 'approve');

      // Approved: visible in catalog and detail.
      await guest.goto('/livestock');
      await guest.getByPlaceholder('Qidirish…').first().fill(title);
      await expect(guest.getByText(title)).toBeVisible();
      await guest.getByRole('link', { name: "Ko'rish" }).first().click();
      await expect(guest).toHaveURL(/\/livestock\//);
      await expect(guest.getByText(title).first()).toBeVisible();
    } finally {
      await guestContext.close();
    }

    // Marking SOLD (owner API action, setup) removes it from the public catalog.
    const soldResponse = await request.patch(`${API_BASE_URL}/my/livestock/${mine!.id}/status`, {
      headers: { Authorization: `Bearer ${me.accessToken}`, 'Content-Type': 'application/json' },
      data: { listingStatus: 'SOLD' },
    });
    expect(soldResponse.ok()).toBeTruthy();

    const guest2Context = await browser.newContext();
    const guest2 = await guest2Context.newPage();
    try {
      await guest2.goto('/livestock');
      await guest2.getByPlaceholder('Qidirish…').first().fill(title);
      await expect(guest2.getByText(title)).toHaveCount(0);
    } finally {
      await guest2Context.close();
    }
  });

  test('owner edits a listing, manages primary photo, then deletes it', async ({
    page,
    request,
    diagnostics,
  }) => {
    const owner = await registerUserViaApi(request, { firstName: 'E2EEditor' });
    const title = uniqueTitle('E2ETahrir');
    const listingId = await createListingViaApi(request, owner, title);
    // After a successful delete the detail query briefly refetches the
    // now-missing resource; a 404 for THIS listing is the expected outcome.
    diagnostics.allow((path, status) => path.endsWith(`/my/livestock/${listingId}`) && status === 404);
    await loginViaUi(page, owner.phone, owner.password);

    // Edit title through the UI.
    await page.goto(`/profile/listings/${listingId}/edit`);
    const editedTitle = `${title}Yangi`;
    await page.getByLabel(/Sarlavha/).fill(editedTitle);
    await page.getByRole('button', { name: 'Saqlash' }).click();
    await page.goto('/profile/listings');
    await expect(page.getByText(editedTitle)).toBeVisible();

    // Photo management on the edit page: upload two, promote the second.
    await page.goto(`/profile/listings/${listingId}/edit`);
    await page.locator('input[type="file"]').first().setInputFiles([pngFile('a.png'), pngFile('b.png')]);
    await expect(page.getByText('Rasmlar (2/5)')).toBeVisible();
    await page.getByRole('button', { name: 'Asosiy qilish' }).first().click();
    await expect(page.getByRole('button', { name: 'Asosiy qilish' })).toHaveCount(1);

    // Client-side validation: unsupported type and oversized file.
    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not an image'),
    });
    await expect(page.getByRole('alert').first()).toContainText('faqat JPEG, PNG yoki WebP');

    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'huge.png',
      mimeType: 'image/png',
      buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
    });
    await expect(page.getByRole('alert').first()).toContainText('5 MB dan oshmasligi kerak');

    // Delete from the owner view with confirmation.
    await page.goto(`/profile/listings/${listingId}`);
    await page.getByRole('button', { name: /O‘chirish/ }).click();
    await expect(page.getByText(/o‘chirishni xohlaysizmi/)).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'O‘chirish' }).click();
    await expect(page).toHaveURL(/\/profile\/listings$/);
    await expect(page.getByText(editedTitle)).toHaveCount(0);
  });
});
