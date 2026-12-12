import { describe, expect, it } from 'vitest';
import { resolveApiBaseUrl } from './env';

describe('resolveApiBaseUrl', () => {
  it('keeps the localhost fallback in development', () => {
    expect(resolveApiBaseUrl(undefined, false)).toBe('http://localhost:8080/api/v1');
  });

  it('honours an explicit development URL', () => {
    expect(resolveApiBaseUrl('http://127.0.0.1:58080/api/v1', false)).toBe(
      'http://127.0.0.1:58080/api/v1',
    );
  });

  it('uses the same-origin proxy when production has no configured URL', () => {
    expect(resolveApiBaseUrl(undefined, true)).toBe('/api/v1');
  });

  it('refuses localhost URLs in production', () => {
    expect(resolveApiBaseUrl('http://localhost:8080/api/v1', true)).toBe('/api/v1');
    expect(resolveApiBaseUrl('http://127.0.0.1:8080/api/v1', true)).toBe('/api/v1');
  });

  it('keeps a real production origin', () => {
    expect(resolveApiBaseUrl('https://api.vetconnect.uz/api/v1', true)).toBe(
      'https://api.vetconnect.uz/api/v1',
    );
  });
});
