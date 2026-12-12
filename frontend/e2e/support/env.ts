/**
 * E2E environment constants. All values are test-only and point at the
 * isolated E2E backend (see frontend/e2e/README.md) — never at development
 * data. Override via environment variables when using alternate ports.
 */
export const API_BASE_URL = process.env.E2E_API_BASE_URL ?? 'http://127.0.0.1:58080/api/v1';

export const ADMIN_PHONE = process.env.E2E_ADMIN_PHONE ?? '+998900000001';
export const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'E2eAdmin123';

export const USER_PASSWORD = 'E2ePassword123';

let counter = 0;

/** Unique Uzbek-format phone number per test user (no cross-test collisions). */
export function uniquePhone(): string {
  counter += 1;
  const suffix = String(1000000 + ((Date.now() + counter * 7919) % 9000000));
  return `+99890${suffix}`;
}

export function uniqueName(prefix: string): string {
  counter += 1;
  return `${prefix}${Date.now()}x${counter}`;
}

export function uniqueTitle(prefix: string): string {
  return uniqueName(prefix);
}
