import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiDelete,
  apiGet,
  ApiClientError,
  CSRF_PROTECTION_HEADER,
  getAccessToken,
  onSessionChange,
  postAuth,
  refreshSession,
  resetAuthClientForTests,
  setAccessToken,
} from './apiClient';

function jsonResponse(
  body: unknown,
  status: number,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  });
}

beforeEach(() => {
  resetAuthClientForTests();
});

afterEach(() => {
  resetAuthClientForTests();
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

describe('apiClient auth, CSRF, and 401 refresh contract', () => {
  it('sends X-CSRF-Protection and credentials include on refresh and logout', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        return jsonResponse(
          {
            success: true,
            data: { accessToken: 'new-jwt', tokenType: 'Bearer', expiresInSeconds: 900, user: {} },
          },
          200,
        );
      }
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await refreshSession();
    await postAuth('/auth/logout');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, refreshInit] = fetchMock.mock.calls[0]!;
    expect(refreshInit?.credentials).toBe('include');
    expect(new Headers(refreshInit?.headers).get(CSRF_PROTECTION_HEADER)).toBe('1');

    const [, logoutInit] = fetchMock.mock.calls[1]!;
    expect(logoutInit?.credentials).toBe('include');
    expect(new Headers(logoutInit?.headers).get(CSRF_PROTECTION_HEADER)).toBe('1');
  });

  it('recovers from 401 via single-flight refresh and retries with the new bearer token', async () => {
    setAccessToken('expired-jwt');
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const authHeader = new Headers(init?.headers).get('Authorization');
      if (url.endsWith('/auth/refresh')) {
        return jsonResponse(
          {
            success: true,
            data: { accessToken: 'fresh-jwt', tokenType: 'Bearer', expiresInSeconds: 900, user: {} },
          },
          200,
        );
      }
      if (authHeader === 'Bearer expired-jwt') {
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Expired', details: [] } },
          401,
        );
      }
      if (authHeader === 'Bearer fresh-jwt') {
        return jsonResponse({ success: true, data: { phoneNumber: '+998901234567' } }, 200);
      }
      return jsonResponse({ success: false, error: { code: 'UNEXPECTED', message: 'Unexpected', details: [] } }, 500);
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiGet<{ phoneNumber: string }>('/users/me');

    expect(result).toEqual({ phoneNumber: '+998901234567' });
    expect(getAccessToken()).toBe('fresh-jwt');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('clears the access token and notifies listeners when refresh after 401 fails', async () => {
    setAccessToken('expired-jwt');
    const listener = vi.fn();
    onSessionChange(listener);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).endsWith('/auth/refresh')) {
          return jsonResponse(
            { success: false, error: { code: 'INVALID_REFRESH_TOKEN', message: 'Expired', details: [] } },
            401,
          );
        }
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Expired', details: [] } },
          401,
        );
      }),
    );

    await expect(apiGet('/users/me')).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
    expect(getAccessToken()).toBeNull();
    expect(listener).toHaveBeenCalledWith(null);
  });

  it.each([403, 429])(
    'refresh %s fails closed: one refresh attempt, no retry loop, session cleared',
    async (refreshStatus) => {
      setAccessToken('expired-jwt');
      const listener = vi.fn();
      onSessionChange(listener);
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).endsWith('/auth/refresh')) {
          return jsonResponse(
            { success: false, error: { code: 'REFRESH_REJECTED', message: 'Rejected', details: [] } },
            refreshStatus,
            refreshStatus === 429 ? { 'Retry-After': '5' } : {},
          );
        }
        return jsonResponse(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Expired', details: [] } },
          401,
        );
      });
      vi.stubGlobal('fetch', fetchMock);

      await expect(apiGet('/users/me')).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(getAccessToken()).toBeNull();
      expect(listener).toHaveBeenCalledWith(null);
    },
  );
});
