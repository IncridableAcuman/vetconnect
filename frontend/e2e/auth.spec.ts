import { expect, test } from '../support/fixtures';
import { loginViaApi, registerUserViaApi } from '../support/api';
import { loginViaUi, logoutViaUi, registerViaUi } from '../support/ui';
import { API_BASE_URL, USER_PASSWORD, uniquePhone } from '../support/env';

test.describe('Authentication', () => {
  test('registration via UI lands on the authenticated dashboard', async ({ page }) => {
    const user = await registerViaUi(page, {
      firstName: 'E2ERegister',
      lastName: 'Ui',
      phone: uniquePhone(),
    });
    expect(user.phone).toMatch(/^\+9989\d{8}$/);
    await expect(page.getByRole('heading', { name: 'Profil' }).first()).toBeVisible();
  });

  test('successful login via UI', async ({ page, request }) => {
    const user = await registerUserViaApi(request, { firstName: 'E2ELogin' });
    await loginViaUi(page, user.phone, user.password);
    await expect(page.getByRole('heading', { name: 'Profil' }).first()).toBeVisible();
  });

  test('invalid credentials stay on login with an alert', async ({ page, diagnostics }) => {
    diagnostics.allow((url, status) => url.includes('/auth/login') && status === 401);
    await page.goto('/login');
    await page.getByLabel(/Telefon raqami/i).fill(uniquePhone());
    await page.getByLabel(/^Parol$/i).fill('WrongPassword1');
    await page.getByRole('button', { name: /Kirish/i }).click();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('alert')).toBeVisible();
  });

  test('protected route redirects anonymous users to login', async ({ page, diagnostics }) => {
    diagnostics.allow((url, status) => url.endsWith('/auth/refresh') && status === 401);
    diagnostics.allow((url, status) => url.endsWith('/users/me') && status === 401);
    await page.goto('/profile/listings');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByLabel(/Telefon raqami/i)).toBeVisible();
  });

  test('logout returns to login and revoked refresh cannot restore the session', async ({
    page,
    request,
    diagnostics,
  }) => {
    diagnostics.allow((url, status) => url.endsWith('/auth/refresh') && status === 401);
    diagnostics.allow((url, status) => url.endsWith('/users/me') && status === 401);
    const user = await registerUserViaApi(request, { firstName: 'E2ELogout' });
    await loginViaUi(page, user.phone, user.password);

    // The refresh cookie exists in the browser jar but is HttpOnly:
    // it must not be readable from JavaScript.
    const cookies = await page.context().cookies();
    expect(cookies.some((cookie) => cookie.name === 'vetconnect_refresh')).toBeTruthy();
    const jsVisible = await page.evaluate(() => document.cookie);
    expect(jsVisible).not.toContain('vetconnect_refresh');

    await logoutViaUi(page);

    // Revoked/rotated refresh credential must be rejected by the API.
    const refreshAttempt = await page.context().request.post(`${API_BASE_URL}/auth/refresh`, {
      headers: { 'X-CSRF-Protection': '1' },
    });
    expect(refreshAttempt.status()).toBe(401);

    // And the UI gate keeps the user out.
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/login/);
  });

  test('session is restored after full page reload via refresh cookie', async ({ page, request }) => {
    const user = await registerUserViaApi(request, { firstName: 'E2EReload' });
    await loginViaUi(page, user.phone, user.password);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Chiqish' }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Profil' }).first()).toBeVisible();
  });

  test('expired access token recovers through automatic refresh and retry', async ({
    page,
    request,
    diagnostics,
  }) => {
    test.setTimeout(150_000);
    diagnostics.allow((path) => path.endsWith('/users/me'));
    const user = await registerUserViaApi(request, { firstName: 'E2EExpiry' });
    const logged = await loginViaApi(request, user.phone, USER_PASSWORD);
    // The isolated E2E backend is configured with a short access-token TTL
    // (JWT_ACCESS_TOKEN_TTL=PT30S); expiresInSeconds comes from the server.
    expect(logged.expiresInSeconds).toBeLessThanOrEqual(60);

    await loginViaUi(page, user.phone, user.password);

    // Wait until the in-memory access token is deterministically expired,
    // driven by the server-provided TTL (not an arbitrary sleep).
    await page.waitForTimeout((logged.expiresInSeconds + 2) * 1000);

    // SPA navigation (no reload): the next API call must hit 401, refresh,
    // and retry successfully — a reload would exercise a different path.
    diagNetworkReset(diagnostics);
    await page.getByRole('link', { name: 'Mening e’lonlarim' }).click();
    await expect(page).toHaveURL(/\/profile\/listings/);
    await expect(page.getByRole('heading', { name: /Mening e’lonlarim/i }).first()).toBeVisible();

    const sequence = diagnostics.network.map((r) => `${r.method} ${r.path} ${r.status}`);
    const saw401 = sequence.some((entry) => entry.includes(' 401'));
    const sawRefresh = sequence.some((entry) => entry.includes('POST /api/v1/auth/refresh 200'));
    expect(saw401, `expected a 401 before refresh; sequence: ${sequence.join(' | ')}`).toBeTruthy();
    expect(sawRefresh, `expected successful refresh; sequence: ${sequence.join(' | ')}`).toBeTruthy();
  });
});

function diagNetworkReset(diagnostics: { network: unknown[] }): void {
  diagnostics.network.length = 0;
}
