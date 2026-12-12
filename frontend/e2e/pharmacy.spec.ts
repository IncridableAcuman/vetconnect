import { expect, test } from './support/fixtures';
import {
  adminToken,
  createBranchViaApi,
  loginViaApi,
  makeProviderViaApi,
  moderateBranchViaApi,
} from './support/api';
import { loginViaUi, selectRegionAndDistrict } from './support/ui';
import { API_BASE_URL, uniqueName } from './support/env';

test.describe('Pharmacy branches', () => {
  test('provider creates a branch, pending stays hidden, approval publishes it with detail', async ({
    page,
    browser,
    request,
    diagnostics,
  }) => {
    // A provider without a veterinary profile legitimately gets 404 here.
    diagnostics.allow((path, status) => path.endsWith('/provider/veterinary-profile/me') && status === 404);
    const adminTok = await adminToken(request);
    const provider = await makeProviderViaApi(request, adminTok);
    await loginViaUi(page, provider.phone, provider.password);

    const branchName = uniqueName('E2EPharm');
    await page.goto('/provider/pharmacies');
    await page.getByRole('button', { name: 'Filial yaratish' }).first().click();
    await page.getByLabel('Dorixona nomi').fill(branchName);
    await page.getByLabel(/Telefon/).fill('+998901234567');
    await page.getByLabel(/Tavsif/).fill('E2E pharmacy branch');
    await selectRegionAndDistrict(page);
    await page.getByLabel(/Manzil/).fill('E2E address 2');
    await page.getByLabel(/Ish vaqti/).fill('08:00-20:00');
    await page.getByRole('button', { name: 'Filial yaratish' }).last().click();

    // The owner list now shows the branch in a pending moderation state.
    await expect(page.getByText(branchName)).toBeVisible();

    // Resolve id + status via the provider API (setup for moderation step).
    const me = await loginViaApi(request, provider.phone, provider.password);
    const listResponse = await request.get(`${API_BASE_URL}/provider/pharmacies`, {
      headers: { Authorization: `Bearer ${me.accessToken}` },
    });
    const listBody = (await listResponse.json()) as {
      data: { items: { id: string; name: string; approvalStatus: string }[] };
    };
    const mine = listBody.data.items.find((item) => item.name === branchName);
    expect(mine, 'created branch must be listed for its owner').toBeTruthy();
    expect(mine!.approvalStatus).toBe('PENDING');

    const guestContext = await browser.newContext();
    const guest = await guestContext.newPage();
    try {
      await guest.goto('/pharmacies');
      await guest.getByLabel('Dorixona nomi').fill(branchName);
      await guest.getByRole('button', { name: 'Qidirish' }).click();
      await expect(guest.getByText(branchName)).toHaveCount(0);

      await moderateBranchViaApi(request, adminTok, mine!.id, 'approve');

      await guest.goto('/pharmacies');
      await guest.getByLabel('Dorixona nomi').fill(branchName);
      await guest.getByRole('button', { name: 'Qidirish' }).click();
      await expect(guest.getByText(branchName)).toBeVisible();

      await guest.getByRole('link', { name: "Ko'rish" }).first().click();
      await expect(guest).toHaveURL(/\/pharmacies\//);
      await expect(guest.getByText(branchName)).toBeVisible();
    } finally {
      await guestContext.close();
    }
  });

  test('submitting a branch without district shows validation', async ({ page, request, diagnostics }) => {
    diagnostics.allow((path, status) => path.endsWith('/provider/veterinary-profile/me') && status === 404);
    const adminTok = await adminToken(request);
    const provider = await makeProviderViaApi(request, adminTok);
    await loginViaUi(page, provider.phone, provider.password);
    await page.goto('/provider/pharmacies');
    await page.getByRole('button', { name: 'Filial yaratish' }).first().click();
    await page.getByLabel('Dorixona nomi').fill(uniqueName('E2EInvalid'));
    await page.getByRole('button', { name: 'Filial yaratish' }).last().click();
    await expect(page.getByText(/Viloyat|Tuman/).first()).toBeVisible();
  });

  test('rejected branch stays out of the public catalog', async ({ browser, request }) => {
    const adminTok = await adminToken(request);
    const provider = await makeProviderViaApi(request, adminTok);
    const branchName = uniqueName('E2EPharmRej');
    const branchId = await createBranchViaApi(request, provider, branchName);
    await moderateBranchViaApi(request, adminTok, branchId, 'reject', 'E2E license expired');

    const guestContext = await browser.newContext();
    const guest = await guestContext.newPage();
    try {
      await guest.goto('/pharmacies');
      await guest.getByLabel('Dorixona nomi').fill(branchName);
      await guest.getByRole('button', { name: 'Qidirish' }).click();
      await expect(guest.getByText(branchName)).toHaveCount(0);
    } finally {
      await guestContext.close();
    }
  });
});
