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
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';

const ITEMS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Users', icon: Users, end: false },
  { to: '/admin/provider-applications', label: 'Applications', icon: FileCheck2, end: false },
  { to: '/admin/moderation', label: 'Moderation', icon: ClipboardList, end: false },
  { to: '/admin/activity-log', label: 'Activity', icon: History, end: false },
  { to: '/admin/veterinarians', label: 'Veterinarians', icon: Stethoscope, end: false },
  { to: '/admin/pharmacies', label: 'Pharmacies', icon: Store, end: false },
  { to: '/admin/livestock', label: 'Livestock', icon: PawPrint, end: false },
] as const;

interface AdminSidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  /** `drawer` renders inside the mobile overlay instead of the desktop column. */
  variant?: 'desktop' | 'drawer';
}

export function AdminSidebar({ collapsed, onToggle, variant = 'desktop' }: AdminSidebarProps) {
  const isDrawer = variant === 'drawer';

  return (
    <aside
      aria-label="Admin navigatsiyasi"
      className={cn(
        'h-full min-h-0 shrink-0 flex-col border-r border-line bg-white',
        isDrawer ? 'flex w-full' : 'hidden transition-[width] duration-200 lg:flex',
      )}
    >
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-line',
          collapsed && !isDrawer ? 'justify-center px-3' : 'justify-between px-4',
        )}
      >
        {collapsed && !isDrawer ? null : (
          <span className="truncate text-lg font-extrabold tracking-tight text-ink">Admin</span>
        )}
        <button
          type="button"
          onClick={onToggle}
          className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={isDrawer ? 'Menyuni yopish' : collapsed ? 'Menyuni ochish' : 'Menyuni yig‘ish'}
        >
          {collapsed && !isDrawer ? (
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <nav aria-label="Admin bo‘limlari" className="min-h-0 flex-1 overflow-y-auto p-3">
        <ul className="space-y-1">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const condensed = collapsed && !isDrawer;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  title={condensed ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center rounded-xl px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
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
                        className={cn('h-[18px] w-[18px] shrink-0', isActive && 'text-primary')}
                        aria-hidden="true"
                      />
                      {condensed ? (
                        <span className="sr-only">{item.label}</span>
                      ) : (
                        <span className="ml-3 truncate">{item.label}</span>
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
