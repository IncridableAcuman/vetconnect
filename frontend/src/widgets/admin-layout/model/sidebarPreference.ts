/**
 * Sidebar collapse preference shared by the admin layout and the Settings
 * appearance section. Storage failures (private mode, disabled storage) are
 * non-fatal: the UI keeps working with the in-memory value.
 */
export const ADMIN_SIDEBAR_PREFERENCE_KEY = 'vetconnect.admin.sidebar.collapsed';

export function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(ADMIN_SIDEBAR_PREFERENCE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(ADMIN_SIDEBAR_PREFERENCE_KEY, String(collapsed));
  } catch {
    // Preference is simply not persisted.
  }
}
