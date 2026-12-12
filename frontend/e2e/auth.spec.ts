import { expect, test } from './support/fixtures';
import { request as apiFactory } from '@playwright/test';
import { registerUserViaApi } from './support/api';
import { loginViaUi, logoutViaUi, registerViaUi } from './support/ui';
import { API_BASE_URL, uniquePhone } from './support/env';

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
    await page.locator('form').getByRole('button', { name: /Kirish/i }).click();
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
    const refreshCookie = cookies.find((cookie) => cookie.name === 'vetconnect_refresh');
    expect(refreshCookie).toBeTruthy();
    expect(refreshCookie!.httpOnly).toBe(true);
    const jsVisible = await page.evaluate(() => document.cookie);
    expect(jsVisible).not.toContain('vetconnect_refresh');

    await logoutViaUi(page);

    // Replaying the pre-logout (now revoked) refresh credential must be
    // rejected. The value is read by the test harness only — never logged.
    // A fresh API context is used so no browser-jar cookies interfere.
    const replayContext = await apiFactory.newContext();
    try {
      const discarded = await replayContext.post(`${API_BASE_URL}/auth/refresh`, {
        headers: {
          'X-CSRF-Protection': '1',
          Origin: 'http://127.0.0.1:5173',
          Cookie: `vetconnect_refresh=${refreshCookie!.value}`,
        },
      });
      expect(discarded.status()).toBe(401);
    } finally {
      await replayContext.dispose();
    }

    // And the UI gate keeps the user out.
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/login/);
  });

  test('session is restored after full page reload via refresh cookie', async ({ page, request, diagnostics }) => {
    diagnostics.allow((path, status) => status === 401 && (path.endsWith('/auth/refresh') || path.endsWith('/users/me')));
    const user = await registerUserViaApi(request, { firstName: 'E2EReload' });
    await loginViaUi(page, user.phone, user.password);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Chiqish' }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Profil' }).first()).toBeVisible();
  });

  test('a 401 response recovers through automatic refresh and retry', async ({
    page,
    request,
    diagnostics,
  }) => {
    // Deterministic, test-only 401: the first owner-listings request is
    // rewritten to 401 (with the backend's real CORS headers), then the
    // retry is allowed through. This exercises the genuine client
    // 401 -> refresh -> retry path without waiting for token expiry and
    // without touching production security behaviour.
    diagnostics.allow((path, status) => path.endsWith('/my/livestock') && status === 401);
    const user = await registerUserViaApi(request, { firstName: 'E2ERefresh' });
    await loginViaUi(page, user.phone, user.password);

    const routeEvents: string[] = [];
    await page.route(/\/api\/v1\/my\/livestock\?/, async (route) => {
      if (routeEvents.includes('401')) {
        routeEvents.push('retry');
        await route.continue();
        return;
      }
      routeEvents.push('401');
      const response = await route.fetch();
      await route.fulfill({
        response,
        status: 401,
        body: JSON.stringify({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'E2E injected 401' },
        }),
      });
    });

    // SPA navigation (no reload): the next API call must hit 401, refresh,
    // and retry successfully — a reload would exercise a different path.
    diagNetworkReset(diagnostics);
    await page.getByRole('link', { name: 'Mening e’lonlarim' }).click();
    await expect(page).toHaveURL(/\/profile\/listings/);
    await expect(page.getByRole('heading', { name: /Mening e’lonlarim/i }).first()).toBeVisible();

    // The intercepted request was answered with 401 and then retried exactly
    // once; the retry succeeded only because the refresh happened in between.
    await expect.poll(() => routeEvents.join(',')).toBe('401,retry');
    // Wait until the retried listing request has actually completed.
    await expect
      .poll(
        () =>
          diagnostics.network.some(
            (record) => record.path.endsWith('/my/livestock') && record.status === 200,
          ),
        { message: 'retried listing request must succeed' },
      )
      .toBe(true);

    const sequence = diagnostics.network.map((r) => `${r.method} ${r.path} ${r.status}`);
    const refreshIndex = sequence.findIndex((entry) => entry.includes('POST /api/v1/auth/refresh 200'));
    const retriedListing = sequence.findIndex(
      (entry, index) => index > refreshIndex && entry.endsWith('/my/livestock 200'),
    );
    expect(refreshIndex, `expected successful refresh; sequence: ${sequence.join(' | ')}`).toBeGreaterThanOrEqual(0);
    expect(retriedListing, `expected a successful retry after refresh; sequence: ${sequence.join(' | ')}`).toBeGreaterThan(refreshIndex);
  });
});

function diagNetworkReset(diagnostics: { network: unknown[] }): void {
  diagnostics.network.length = 0;
}
