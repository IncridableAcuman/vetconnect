import { env } from '@/shared/lib/env';

const API_PREFIX = '/api/v1';

/**
 * The backend returns root-relative photo urls (`/api/v1/livestock/...`). In
 * local development the SPA (5173) and API (8080) are different origins, so a
 * bare `/api/...` would hit Vite. Docker/nginx serves both from one origin and
 * the resolved url is identical there.
 */
export function resolvePhotoUrl(url: string): string {
  if (!url) return url;
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  if (!url.startsWith('/api/')) return url;
  try {
    const origin = new URL(env.apiBaseUrl, window.location.origin).origin;
    return `${origin}${url}`;
  } catch {
    return url;
  }
}

/**
 * `/api/v1/livestock/...` → `/livestock/...` for the API client, whose base url
 * already ends with `/api/v1`.
 */
export function toApiPath(url: string): string {
  if (!url) return url;
  let path = url;
  if (/^https?:/i.test(url)) {
    path = new URL(url).pathname;
  }
  return path.startsWith(API_PREFIX) ? path.slice(API_PREFIX.length) : path;
}
