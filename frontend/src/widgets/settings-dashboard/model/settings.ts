import { Bell, Languages, Palette, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import type { DashboardIcon } from '@/widgets/dashboard/model/navigation';

export type SettingsTabKey =
  | 'general'
  | 'appearance'
  | 'language'
  | 'notifications'
  | 'security';

export interface SettingsTab {
  key: SettingsTabKey;
  icon: DashboardIcon;
  /** Section exists in navigation but its controls are not supported yet. */
  comingSoon?: boolean;
}

export const SETTINGS_TABS: readonly SettingsTab[] = [
  { key: 'general', icon: SlidersHorizontal },
  { key: 'appearance', icon: Palette },
  { key: 'language', icon: Languages },
  { key: 'notifications', icon: Bell, comingSoon: true },
  { key: 'security', icon: ShieldCheck },
] as const;

export const DEFAULT_SETTINGS_TAB: SettingsTabKey = 'general';

/** Falls back to the general section for unknown or missing `?tab=` values. */
export function resolveSettingsTab(value: string | null | undefined): SettingsTabKey {
  return SETTINGS_TABS.some((tab) => tab.key === value)
    ? (value as SettingsTabKey)
    : DEFAULT_SETTINGS_TAB;
}

export function settingsTabHref(tab: SettingsTabKey): string {
  return `/profile/settings?tab=${tab}`;
}
