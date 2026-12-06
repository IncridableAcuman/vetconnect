import { env } from '@/shared/lib/env';
import type { ApiErrorDetail, ApiErrorResponse, ApiResponse } from '@/shared/types/api';
import type { AuthSessionData } from '@/shared/types/auth';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly correlationId?: string;
  readonly fieldErrors: ApiErrorDetail[];

  constructor(
    status: number,
    code: string,
    message: string,
    correlationId?: string,
    fieldErrors: ApiErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.correlationId = correlationId;
    this.fieldErrors = fieldErrors;
  }
}

/**
 * Custom header required by cookie-authenticated refresh/logout. Browsers cannot
 * send it cross-site without a CORS preflight, which the allowlist blocks.
 */
export const CSRF_PROTECTION_HEADER = 'X-CSRF-Protection';

let accessToken: string | null = null;
let refreshPromise: Promise<AuthSessionData | null> | null = null;
let sessionListener: ((session: AuthSessionData | null) => void) | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function onSessionChange(
  listener: (session: AuthSessionData | null) => void,
): () => void {
  sessionListener = listener;
  return () => {
    if (sessionListener === listener) {
      sessionListener = null;
    }
  };
}

function notifySession(session: AuthSessionData | null): void {
  sessionListener?.(session);
}

export function clearLocalSession(): void {
  accessToken = null;
  notifySession(null);
}

/**
 * Resets module state between tests. Not used by application code.
 */
export function resetAuthClientForTests(): void {
  accessToken = null;
  refreshPromise = null;
  sessionListener = null;
}

interface RequestOptions {
  method: string;
  body?: unknown;
  headers?: HeadersInit;
  retryOnUnauthorized?: boolean;
}

function baseHeaders(): Record<string, string> {
  return { Accept: 'application/json' };
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const headers = new Headers(baseHeaders());
  new Headers(options.headers).forEach((value, key) => headers.set(key, value));

  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  return fetch(`${env.apiBaseUrl}${path}`, {
    method: options.method,
    headers,
    credentials: 'include',
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

async function readPayload(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function toError(response: Response, payload: unknown): ApiClientError {
  const errorPayload = payload as ApiErrorResponse | null;
  return new ApiClientError(
    response.status,
    errorPayload?.error?.code ?? 'API_ERROR',
    errorPayload?.error?.message ?? 'So‘rovni bajarishda xatolik yuz berdi',
    errorPayload?.correlationId,
    errorPayload?.error?.details ?? [],
  );
}

/**
 * Single-flight refresh: concurrent callers share one refresh request, avoiding
 * refresh storms and infinite refresh loops.
 */
export async function refreshSession(): Promise<AuthSessionData | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${env.apiBaseUrl}/auth/refresh`, {
        method: 'POST',
        headers: {
          ...baseHeaders(),
          [CSRF_PROTECTION_HEADER]: '1',
        },
        credentials: 'include',
      });
      const payload = (await readPayload(response)) as ApiResponse<AuthSessionData> | null;

      if (!response.ok || !payload?.success) {
        if (accessToken) {
          accessToken = null;
          notifySession(null);
        }
        return null;
      }

      accessToken = payload.data.accessToken;
      notifySession(payload.data);
      return payload.data;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function request<T>(path: string, options: RequestOptions): Promise<T> {
  const retryOnUnauthorized = options.retryOnUnauthorized ?? true;
  const response = await send(path, options);
  let payload = await readPayload(response);

  if (response.status === 401 && retryOnUnauthorized && !path.startsWith('/auth/')) {
    const session = await refreshSession();
    if (session) {
      const retried = await send(path, options);
      const retriedPayload = await readPayload(retried);
      if (!retried.ok) {
        throw toError(retried, retriedPayload);
      }
      if (retriedPayload === null) {
        return undefined as T;
      }
      if (!(retriedPayload as ApiResponse<T>).success) {
        throw toError(retried, retriedPayload);
      }
      return (retriedPayload as ApiResponse<T>).data;
    }
  }

  if (!response.ok) {
    throw toError(response, payload);
  }
  // 204 No Content (photo/listing delete) carries no envelope - that is success.
  if (payload === null) {
    return undefined as T;
  }
  if (!(payload as ApiResponse<T>).success) {
    throw toError(response, payload);
  }

  return (payload as ApiResponse<T>).data;
}

/**
 * Posts public authentication requests. A successful login/register stores the
 * access token in memory and notifies the session listener.
 */
export async function postAuth<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${env.apiBaseUrl}${path}`, {
    method: 'POST',
    headers: {
      ...baseHeaders(),
      'Content-Type': 'application/json',
      [CSRF_PROTECTION_HEADER]: '1',
    },
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await readPayload(response);

  if (!response.ok) {
    throw toError(response, payload);
  }
  if (payload === null) {
    return undefined as T;
  }
  if (!(payload as ApiResponse<T>).success) {
    throw toError(response, payload);
  }

  const data = (payload as ApiResponse<AuthSessionData>).data;
  if (data && typeof data === 'object' && 'accessToken' in data) {
    accessToken = data.accessToken;
    notifySession(data);
  }
  return data as T;
}

export async function apiGet<T>(path: string, init?: RequestInit): Promise<T> {
  return request<T>(path, {
    method: 'GET',
    headers: init?.headers,
  });
}

/**
 * GET a binary resource (livestock photo bytes) with the bearer token. `<img>`
 * cannot send Authorization headers, so owner previews of non-public photos are
 * fetched here and rendered from an object URL.
 */
export async function apiGetBlob(path: string): Promise<Blob> {
  let response = await send(path, { method: 'GET' });
  if (response.status === 401 && !path.startsWith('/auth/')) {
    const session = await refreshSession();
    if (session) {
      response = await send(path, { method: 'GET' });
    }
  }
  if (!response.ok) {
    throw toError(response, await readPayload(response));
  }
  return response.blob();
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: 'POST', body });
}

/** Multipart form upload (no Content-Type set; browser adds boundary). */
export async function apiPostForm<T>(path: string, formData: FormData): Promise<T> {
  const headers = new Headers(baseHeaders());
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  const response = await fetch(`${env.apiBaseUrl}${path}`, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: formData,
  });
  const payload = await readPayload(response);
  if (!response.ok || !(payload as ApiResponse<T> | null)?.success) {
    throw toError(response, payload);
  }
  return (payload as ApiResponse<T>).data;
}

export async function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: 'PUT', body });
}

export async function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: 'PATCH', body });
}

export async function apiDelete<T>(path: string): Promise<T> {
  return request<T>(path, { method: 'DELETE' });
}
