import { Headphones, PanelLeftClose, PanelLeftOpen, Phone } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { LogoutButton } from '@/features/auth-logout/ui/LogoutButton';
import { cn } from '@/shared/lib/cn';
import { env } from '@/shared/lib/env';
import { BrandMark } from '@/shared/ui/brand-mark';
import {
  DASHBOARD_NAV_ITEMS,
  isNavItemActive,
} from '../model/navigation';

const SUPPORT_PHONE = '+998 71 123 45 67';
const SUPPORT_PHONE_HREF = 'tel:+998711234567';

interface DashboardSidebarProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export function DashboardSidebar({
  collapsed,
  onToggleCollapsed,
}: DashboardSidebarProps) {
  const { pathname, hash } = useLocation();
  const { user } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <aside
      aria-label="Foydalanuvchi paneli"
      className={cn(
        'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-white transition-[width] duration-300 ease-expo lg:flex',
        collapsed ? 'w-[76px]' : 'w-[260px]',
      )}
    >
      <div
        className={cn(
          'flex h-[72px] shrink-0 items-center border-b border-line',
          collapsed ? 'justify-center px-3' : 'justify-between gap-2 px-5',
        )}
      >
        <Link
          to="/"
          aria-label={`${env.appName} bosh sahifasi`}
          className="flex min-w-0 items-center gap-2.5 rounded-lg text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BrandMark className="h-9 w-9 shrink-0 text-primary" />
          <span
            className={cn(
              'truncate text-[1.25rem] font-extrabold tracking-tight',
              collapsed ? 'sr-only' : 'block',
            )}
          >
            {env.appName}
          </span>
        </Link>

        {collapsed ? null : (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label="Yon panelni yig‘ish"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-subtle hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        )}
      </div>

      {collapsed ? (
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label="Yon panelni ochish"
          className="mx-auto mt-3 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-subtle hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
      ) : null}

      <nav
        aria-label="Panel navigatsiyasi"
        className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4"
      >
        <p
          className={cn(
            'px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground',
            collapsed && 'sr-only',
          )}
        >
          Panel
        </p>
        <ul className="space-y-1">
          {DASHBOARD_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavItemActive(item, pathname, hash);

            return (
              <li key={item.key}>
                <Link
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    'flex items-center rounded-xl text-[13.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    collapsed
                      ? 'h-11 justify-center px-0'
                      : 'gap-3 px-3 py-2.5',
                    active
                      ? 'bg-mint font-semibold text-primary'
                      : 'text-[#3d4b43] hover:bg-subtle hover:text-primary',
                  )}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span className={cn('truncate', collapsed && 'sr-only')}>
                    {item.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div
        className={cn(
          'shrink-0 border-t border-line p-3',
          collapsed && 'flex justify-center',
        )}
      >
        {collapsed ? (
          <a
            href={SUPPORT_PHONE_HREF}
            aria-label={`Qo‘llab-quvvatlash: ${SUPPORT_PHONE}`}
            title={`Qo‘llab-quvvatlash: ${SUPPORT_PHONE}`}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-mint hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Headphones className="h-[18px] w-[18px]" aria-hidden="true" />
          </a>
        ) : (
          <div className="rounded-2xl border border-[#dcebdf] bg-mint/70 p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-primary ring-1 ring-primary/10">
                <Headphones className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-bold leading-tight text-ink">
                  Yordam kerakmi?
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#4c5a51]">
                  Qo‘llab-quvvatlash xizmati
                </p>
              </div>
            </div>
            <a
              href={SUPPORT_PHONE_HREF}
              className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-white px-3 text-[11.5px] font-semibold text-primary ring-1 ring-primary/15 transition-colors hover:bg-white/70 hover:ring-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              {SUPPORT_PHONE}
            </a>
          </div>
        )}

        {/* In the collapsed rail the label is hidden visually but stays in the
            accessibility tree, so the icon-only button keeps its name. */}
        <LogoutButton
          className={cn(
            'mt-2 text-[#3d4b43] hover:bg-subtle hover:text-primary [&_svg]:h-[18px] [&_svg]:w-[18px] [&_svg]:shrink-0',
            collapsed
              ? 'h-11 w-11 justify-center gap-0 p-0 text-[0px]'
              : 'h-auto w-full justify-start gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium',
          )}
        />
      </div>
    </aside>
  );
}
