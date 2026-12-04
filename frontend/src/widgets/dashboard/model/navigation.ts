import type { ComponentType } from 'react';
import {
  ClipboardList,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  UserRound,
} from 'lucide-react';

export type DashboardIcon = ComponentType<{ className?: string }>;

export interface DashboardNavItem {
  key: 'dashboard' | 'profile' | 'listings' | 'provider' | 'settings';
  label: string;
  /** Compact label used by the mobile bottom navigation. */
  mobileLabel?: string;
  to: string;
  /** In-page anchor on the public landing page, when the item scrolls there. */
  hash?: string;
  icon: DashboardIcon;
  /**
   * The settings entry points at the profile editor until a dedicated settings
   * route exists, so it deliberately never shows itself as the active route.
   */
  tracksActiveRoute?: boolean;
  showInMobileNav?: boolean;
}

export const DASHBOARD_NAV_ITEMS: readonly DashboardNavItem[] = [
  {
    key: 'dashboard',
    label: 'Bosh panel',
    mobileLabel: 'Panel',
    to: '/profile',
    icon: LayoutDashboard,
    tracksActiveRoute: true,
    showInMobileNav: true,
  },
  {
    key: 'profile',
    label: 'Mening profilim',
    mobileLabel: 'Profil',
    to: '/profile/edit',
    icon: UserRound,
    tracksActiveRoute: true,
    showInMobileNav: true,
  },
  {
    key: 'listings',
    label: 'Mening e’lonlarim',
    mobileLabel: 'E’lonlar',
    to: '/#chorva-elonlari',
    hash: 'chorva-elonlari',
    icon: ClipboardList,
    tracksActiveRoute: true,
    showInMobileNav: true,
  },
  {
    key: 'provider',
    label: 'Provayder arizasi',
    mobileLabel: 'Ariza',
    to: '/provider-application',
    icon: ShieldCheck,
    tracksActiveRoute: true,
    showInMobileNav: true,
  },
  {
    key: 'settings',
    label: 'Sozlamalar',
    to: '/profile/edit',
    icon: Settings,
    tracksActiveRoute: false,
  },
] as const;

export const MOBILE_NAV_ITEMS = DASHBOARD_NAV_ITEMS.filter(
  (item) => item.showInMobileNav,
);

export function isNavItemActive(
  item: DashboardNavItem,
  pathname: string,
  hash: string,
): boolean {
  if (item.tracksActiveRoute === false) {
    return false;
  }

  if (item.hash) {
    return pathname === '/' && hash === `#${item.hash}`;
  }

  return pathname === item.to;
}
