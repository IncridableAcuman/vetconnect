import { defineConfig, devices } from '@playwright/test';

/**
 * M06.6B browser E2E configuration.
 *
 * - Chromium only. Full business journeys run on the `desktop` project
 *   (1440x900); 1024/768/390 projects run only the responsive smoke suite.
 * - The Vite dev server is started by Playwright (`webServer`); the backend
 *   is NEVER started here — it must already be running isolated (see
 *   frontend/e2e/README.md). Tests never talk to the development database.
 * - Workers: 1, retries: 0 (local determinism beats masking flakes).
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5173';
const apiBaseURL = process.env.E2E_API_BASE_URL ?? 'http://127.0.0.1:58080/api/v1';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: './e2e/test-results',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
      testDir: './e2e',
    },
    {
      name: 'laptop-1280',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
      testDir: './e2e/responsive',
    },
    {
      name: 'tablet-1024',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1024, height: 768 } },
      testDir: './e2e/responsive',
    },
    {
      name: 'tablet-768',
      use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } },
      testDir: './e2e/responsive',
    },
    {
      name: 'mobile-390',
      use: { ...devices['Pixel 5'], viewport: { width: 390, height: 844 } },
      testDir: './e2e/responsive',
    },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5173',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      VITE_API_BASE_URL: apiBaseURL,
    },
  },
});
