import { beforeEach, describe, expect, it } from 'vitest';
import {
  ADMIN_SIDEBAR_PREFERENCE_KEY,
  readSidebarCollapsed,
  writeSidebarCollapsed,
} from './sidebarPreference';

describe('admin sidebar preference', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defaults to expanded when nothing is stored', () => {
    expect(readSidebarCollapsed()).toBe(false);
  });

  it('persists and restores the collapsed preference', () => {
    writeSidebarCollapsed(true);
    expect(window.localStorage.getItem(ADMIN_SIDEBAR_PREFERENCE_KEY)).toBe('true');
    expect(readSidebarCollapsed()).toBe(true);

    writeSidebarCollapsed(false);
    expect(readSidebarCollapsed()).toBe(false);
  });
});
