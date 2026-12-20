/**
 * Notification action URLs come from the server and are rendered with the
 * router. Only same-origin absolute paths are allowed: schemes
 * (javascript:, data:, https:), protocol-relative URLs (//host) and
 * backslash tricks are rejected.
 */
export function isSafeInternalRoute(url: string | null | undefined): url is string {
  if (!url) {
    return false;
  }
  const value = url.trim();
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return false;
  }
  return !/[\u0000-\u001f\u007f]/.test(value);
}
