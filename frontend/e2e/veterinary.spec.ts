import { expect, test } from './support/fixtures';
import {
  adminToken,
  createVetProfileViaApi,
  loginViaApi,
  makeProviderViaApi,
  moderateVetProfileViaApi,
} from './support/api';
import { loginViaUi, selectRegionAndDistrict } from './support/ui';
import { API_BASE_URL, uniqueName } from './support/env';

test.describe('Veterinary profiles', () => {
  test('provider creates a profile, it stays hidden while pending, then becomes public after approval', async ({
    page,
    browser,
    request,
    diagnostics,
  }) => {
    // Before the profile exists, the provider dashboard's lookup returns 404.
    diagnostics.allow((path, status) => path.endsWith('/provider/veterinary-profile/me') && status === 404);
    const adminTok = await adminToken(request);
    const provider = await makeProviderViaApi(request, adminTok);
    await loginViaUi(page, provider.phone, provider.password);

    const firstName = uniqueName('E2EVet');
    const fullName = `${firstName} E2EDoctor`;
    const title = uniqueName('DoctorTitle');
    await page.goto('/provider/veterinary-profile');
    await page.getByLabel('Ism', { exact: true }).fill(firstName);
    await page.getByLabel('Familiya', { exact: true }).fill('E2EDoctor');
    await page.getByLabel(/Kasbiy unvon/).fill(title);
    await page.getByLabel(/Mutaxassislik/).selectOption({ index: 1 });
    await page.getByLabel(/Tajriba/).fill('5');
    await page.getByLabel(/Telefon/).fill('+998901234567');
    await page.getByLabel(/Ma'lumotnoma/).fill('Veterinary institute');
    await page.getByLabel(/Tavsif/).fill('E2E profile description');
    await selectRegionAndDistrict(page);
    await page.getByLabel(/Manzil/).fill('E2E address 1');
    await page.getByRole('button', { name: 'Profil yaratish' }).click();

    // Moderation status is presented to the provider after creation.
    await expect(page.getByRole('heading', { name: 'Profil holati' })).toBeVisible();
    await expect(page.getByText('Kutilmoqda').first()).toBeVisible();

    // Resolve the created profile id through the provider API (setup only).
    const me = await loginViaApi(request, provider.phone, provider.password);
    const profileResponse = await request.get(`${API_BASE_URL}/provider/veterinary-profile/me`, {
      headers: { Authorization: `Bearer ${me.accessToken}` },
    });
    const profileBody = (await profileResponse.json()) as { data: { id: string; approvalStatus: string } };
    expect(profileResponse.ok()).toBeTruthy();
    expect(profileBody.data.approvalStatus).toBe('PENDING');

    const guestContext = await browser.newContext();
    const guest = await guestContext.newPage();
    try {
      await guest.goto('/veterinarians');
      await guest.getByLabel('Ism yoki familiya').fill(firstName);
      await expect(guest.getByText(firstName)).toHaveCount(0);

      await moderateVetProfileViaApi(request, adminTok, profileBody.data.id, 'approve');

      await guest.goto('/veterinarians');
      await guest.getByLabel('Ism yoki familiya').fill(firstName);
      const card = guest
        .locator('div')
        .filter({ has: guest.getByRole('heading', { name: fullName }) })
        .filter({ has: guest.getByRole('link', { name: 'Batafsil' }) })
        .last();
      await expect(card).toBeVisible();
      await expect(card.getByText(title, { exact: true })).toBeVisible();

      await card.getByRole('link', { name: 'Batafsil' }).click();
      await expect(guest).toHaveURL(/\/veterinarians\//);
      await expect(guest.getByRole('heading', { name: fullName })).toBeVisible();
    } finally {
      await guestContext.close();
    }
  });

  test('rejected profile never appears in the public catalog', async ({ browser, request }) => {
    const adminTok = await adminToken(request);
    const provider = await makeProviderViaApi(request, adminTok);
    const firstName = uniqueName('E2EVetRej');
    const profileId = await createVetProfileViaApi(request, provider, firstName);
    await moderateVetProfileViaApi(request, adminTok, profileId, 'reject', 'E2E incomplete documents');

    const guestContext = await browser.newContext();
    const guest = await guestContext.newPage();
    try {
      await guest.goto('/veterinarians');
      await guest.getByLabel('Ism yoki familiya').fill(firstName);
      await expect(guest.getByText(firstName)).toHaveCount(0);
    } finally {
      await guestContext.close();
    }
  });
});
