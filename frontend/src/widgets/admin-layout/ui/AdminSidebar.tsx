import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Stethoscope,
  Store,
  PawPrint,
  FileCheck2,
  ClipboardList,
  History,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { BrandMark } from '@/shared/ui/brand-mark';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const GROUPS: NavGroup[] = [
  {
    label: 'Asosiy',
    items: [
      { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/admin/users', label: 'Users', icon: Users },
      { to: '/admin/provider-applications', label: 'Provider Applications', icon: FileCheck2 },
      { to: '/admin/moderation', label: 'Moderation', icon: ClipboardList },
      { to: '/admin/activity-log', label: 'Activity Log', icon: History },
    ],
  },
  {
    label: 'Boshqaruv',
    items: [
      { to: '/admin/veterinarians', label: 'Veterinarians', icon: Stethoscope },
      { to: '/admin/pharmacies', label: 'Pharmacies', icon: Store },
      { to: '/admin/livestock', label: 'Livestock', icon: PawPrint },
    ],
  },
  {
    label: 'Tizim',
    items: [{ to: '/admin/settings', label: 'Settings', icon: Settings }],
  },
];

interface AdminSidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  /** `drawer` renders inside the mobile overlay instead of the desktop column. */
  variant?: 'desktop' | 'drawer';
}

export function AdminSidebar({ collapsed, onToggle, variant = 'desktop' }: AdminSidebarProps) {
  const isDrawer = variant === 'drawer';
  const condensed = collapsed && !isDrawer;

  return (
    <aside
      aria-label="Admin navigatsiyasi"
      className={cn(
        'h-full min-h-0 shrink-0 flex-col border-r border-line bg-white',
        isDrawer ? 'flex w-full' : 'hidden transition-[width] duration-200 ease-expo lg:flex',
      )}
    >
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-line',
          condensed ? 'justify-center px-3' : 'justify-between px-4',
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-sm">
            <BrandMark className="h-5 w-5" />
          </span>
          {condensed ? null : (
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-extrabold leading-tight tracking-tight text-ink">
                VetConnect
              </span>
              <span className="block truncate text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Admin workspace
              </span>
            </span>
          )}
        </span>
        {condensed ? null : (
          <button
            type="button"
            onClick={onToggle}
            className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-subtle hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={isDrawer ? 'Menyuni yopish' : 'Menyuni yig‘ish'}
            aria-expanded={!collapsed}
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {condensed ? (
        <div className="flex justify-center border-b border-line py-2">
          <button
            type="button"
            onClick={onToggle}
            className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-subtle hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Menyuni ochish"
          >
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <nav aria-label="Admin bo‘limlari" className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        {GROUPS.map((group) => (
          <div key={group.label} className="mb-4 last:mb-0">
            {condensed ? (
              <div className="mx-auto mb-2 h-px w-6 bg-line" aria-hidden="true" />
            ) : (
              <p className="mb-1.5 px-3 text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground/80">
                {group.label}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to} className="relative">
                    <NavLink
                      to={item.to}
                      end={item.end}
                      title={condensed ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'group flex items-center rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          condensed && 'justify-center',
                          isActive
                            ? 'bg-mint text-primary'
                            : 'text-[#3d4b43] hover:bg-subtle hover:text-primary',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={cn(
                              'h-[18px] w-[18px] shrink-0',
                              isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-primary',
                            )}
                            aria-hidden="true"
                          />
                          {condensed ? (
                            <>
                              <span className="sr-only">{item.label}</span>
                              <span
                                role="tooltip"
                                className="pointer-events-none absolute left-full z-50 ml-2 hidden whitespace-nowrap rounded-lg bg-forest px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg group-hover:block group-focus-visible:block"
                              >
                                {item.label}
                              </span>
                            </>
                          ) : (
                            <span className="ml-3 truncate">{item.label}</span>
                          )}
                          {isActive && !condensed ? (
                            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                          ) : null}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {condensed ? null : (
        <div className="shrink-0 border-t border-line p-3">
          <div className="flex items-center gap-2.5 rounded-xl bg-subtle px-3 py-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate text-[11.5px] font-semibold text-ink">Administrator rejimi</p>
              <p className="truncate text-[10.5px] text-muted-foreground">
                Faqat ADMIN ruxsatlari
              </p>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
