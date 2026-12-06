import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Users, Stethoscope, Store, PawPrint, Settings, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

const ITEMS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/veterinarians', label: 'Veterinarians', icon: Stethoscope },
  { to: '/admin/pharmacies', label: 'Pharmacies', icon: Store },
  { to: '/admin/livestock', label: 'Livestock', icon: PawPrint },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
] as const;

export function AdminSidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { pathname } = useLocation();
  return (
    <aside className={cn('hidden h-screen shrink-0 flex-col border-r border-line bg-white transition-[width] duration-200 lg:flex', collapsed ? 'w-[72px]' : 'w-[240px]')}>
      <div className="flex h-16 items-center justify-between border-b border-line px-4">
        {!collapsed && <span className="text-lg font-extrabold text-ink">Admin</span>}
        <button onClick={onToggle} className="rounded-lg p-2 text-muted-foreground hover:bg-subtle" aria-label="Toggle sidebar">
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto p-3">
        <ul className="space-y-1">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.to;
            return (
              <li key={item.to}>
                <Link to={item.to} aria-current={active ? 'page' : undefined} className={cn('flex items-center rounded-xl px-3 py-2.5 text-sm font-medium transition-colors', collapsed && 'justify-center', active ? 'bg-mint text-primary' : 'text-[#3d4b43] hover:bg-subtle hover:text-primary')}>
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  {!collapsed && <span className="ml-3 truncate">{item.label}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
