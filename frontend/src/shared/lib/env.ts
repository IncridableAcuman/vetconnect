const LOCAL_DEV_API_BASE_URL = 'http://localhost:8080/api/v1';
const SAME_ORIGIN_API_BASE_URL = '/api/v1';

function isLocalhostUrl(value: string): boolean {
  try {
    const { hostname } = new URL(value);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  } catch {
    // Relative values such as /api/v1 are intentionally not localhost URLs.
    return false;
  }
}

/**
 * Resolves the API base URL for both environments.
 *
 * Local development keeps the historic localhost fallback. Production must
 * never point at the visitor's own device, so an unset or localhost value
 * falls back to the same-origin nginx reverse proxy instead.
 */
export function resolveApiBaseUrl(
  configured: string | undefined,
  isProduction: boolean,
): string {
  const value = configured?.trim();
  if (!isProduction) {
    return value || LOCAL_DEV_API_BASE_URL;
  }
  if (value && !isLocalhostUrl(value)) {
    return value;
  }
  return SAME_ORIGIN_API_BASE_URL;
}

// Replaced at build time by vite.config.ts (and vitest.config.ts for tests).
declare const __VETCONNECT_API_BASE_URL__: string;

export const env = {
  apiBaseUrl: resolveApiBaseUrl(__VETCONNECT_API_BASE_URL__, import.meta.env.PROD),
  appName: (import.meta.env.VITE_APP_NAME as string | undefined) ?? 'VetConnect',
} as const;
