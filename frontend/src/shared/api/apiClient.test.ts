import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiDelete, apiGet, ApiClientError } from './apiClient';

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiClient empty responses', () => {
  it('treats 204 No Content as success instead of an API error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

    await expect(apiDelete('/my/livestock/1')).resolves.toBeUndefined();
  });

  it('still throws for error responses with an envelope', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          { success: false, error: { code: 'RESOURCE_NOT_FOUND', message: 'Topilmadi', details: [] } },
          404,
        ),
      ),
    );

    await expect(apiDelete('/my/livestock/missing')).rejects.toMatchObject({
      status: 404,
      code: 'RESOURCE_NOT_FOUND',
    } satisfies Partial<ApiClientError>);
  });

  it('returns the envelope data for successful JSON responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ success: true, data: { id: '1' }, timestamp: '', correlationId: '' }, 200),
      ),
    );

    await expect(apiGet<{ id: string }>('/my/livestock/1')).resolves.toEqual({ id: '1' });
  });
});
