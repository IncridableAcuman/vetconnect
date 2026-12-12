import { expect, test as base, type Page } from '@playwright/test';

/**
 * Browser diagnostics fixture.
 *
 * Collects console errors, unhandled page errors, failed requests and
 * HTTP >=400 responses, then FAILS the test at teardown if anything
 * unexpected was recorded. Tests register explicit allowances for expected
 * HTTP outcomes (e.g. an intentional 401 on invalid login):
 *
 *   diag.allow((url, status) => url.includes('/auth/login') && status === 401);
 *
 * Intentionally aborted requests (ERR_ABORTED) and websocket failures are
 * always filtered. FavIcon 404s are filtered. Everything else is a failure —
 * diagnostics are never silently swallowed.
 */
export interface NetworkRecord {
  method: string;
  path: string;
  status: number;
}

export interface Diagnostics {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
  network: NetworkRecord[];
  allow(predicate: (url: string, status: number) => boolean): void;
}

type AllowPredicate = (url: string, status: number) => boolean;

export const test = base.extend<{ diagnostics: Diagnostics }>({
  diagnostics: [
    async ({ page }: { page: Page }, use: (diag: Diagnostics) => Promise<void>) => {
      const allowances: AllowPredicate[] = [
        (url, status) => url.includes('favicon') && status === 404,
      ];
      const diag: Diagnostics = {
        consoleErrors: [],
        pageErrors: [],
        failedRequests: [],
        network: [],
        allow(predicate: AllowPredicate) {
          allowances.push(predicate);
        },
      };

      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        const text = message.text();
        // Chromium also reports HTTP failures as console errors; those are
        // evaluated precisely (with per-test allowances) via network records.
        if (text.startsWith('Failed to load resource')) return;
        diag.consoleErrors.push(text);
      });
      page.on('pageerror', (error) => {
        diag.pageErrors.push(error.message);
      });
      page.on('requestfailed', (request) => {
        const url = request.url();
        if (url.startsWith('ws://') || url.startsWith('wss://')) return;
        const failure = request.failure()?.errorText ?? 'unknown';
        if (failure.includes('ERR_ABORTED')) return;
        diag.failedRequests.push(`${request.method()} ${url} — ${failure}`);
      });
      page.on('response', (response) => {
        const url = response.url();
        let path = url;
        try {
          path = new URL(url).pathname;
        } catch {
          /* keep raw url */
        }
        diag.network.push({ method: response.request().method(), path, status: response.status() });
      });

      await use(diag);

      const unexpectedBadResponses = diag.network
        .filter((record) => record.status >= 400)
        .filter((record) => !allowances.some((predicate) => predicate(record.path, record.status)))
        .map((record) => `${record.method} ${record.path} → ${record.status}`);

      expect(diag.pageErrors, 'unhandled page errors').toEqual([]);
      expect(diag.consoleErrors, 'browser console errors').toEqual([]);
      expect(diag.failedRequests, 'failed network requests').toEqual([]);
      expect(unexpectedBadResponses, 'unexpected HTTP >=400 responses').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
