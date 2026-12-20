import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  ExternalLink,
  Home,
  LogOut,
  Menu,
  PanelLeft,
  Settings,
  UserRound,
} from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { NotificationBell } from '@/features/notifications';
import { cn } from '@/shared/lib/cn';

const SEGMENT_LABELS: Record<string, string> = {
  admin: 'Admin',
  users: 'Users',
  'provider-applications': 'Provider Applications',
  moderation: 'Moderation',
  'activity-log': 'Activity Log',
  veterinarians: 'Veterinarians',
  pharmacies: 'Pharmacies',
  livestock: 'Livestock',
  settings: 'Settings',
  profile: 'My Profile',
};

interface AdminTopbarProps {
  onMenu: () => void;
  onToggleSidebar: () => void;
}

export function AdminTopbar({ onMenu, onToggleSidebar }: AdminTopbarProps) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const segments = pathname.split('/').filter(Boolean);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onClick = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  const displayName = user
    ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || 'Admin'
    : 'Admin';
  const initials = (
    `${user?.firstName?.[0] ?? ''}${user?.lastName?.[0] ?? ''}` || 'AD'
  ).toUpperCase();

  async function handleLogout() {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    setLogoutError(null);
    try {
      await logout();
      // Same destination as the shared LogoutButton: the existing auth flow.
      navigate('/login', { replace: true });
    } catch {
      setLogoutError('Chiqish amalga oshmadi. Qayta urinib ko‘ring.');
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <header className="z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onMenu}
          className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
          aria-label="Menyuni ochish"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onToggleSidebar}
          className="hidden rounded-lg p-2 text-muted-foreground transition-colors hover:bg-subtle hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex"
          aria-label="Yon menyuni yig‘ish yoki ochish"
        >
          <PanelLeft className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>

        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex min-w-0 items-center gap-1 text-[12.5px]">
            <li className="shrink-0">
              <Link
                to="/admin"
                className="flex items-center gap-1.5 rounded-md px-1.5 py-1 font-semibold text-muted-foreground transition-colors hover:bg-subtle hover:text-primary"
              >
                <Home className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            </li>
            {segments.slice(1).map((segment, index) => {
              const isLast = index === segments.length - 2;
              return (
                <li key={`${segment}-${index}`} className="flex min-w-0 items-center gap-1">
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" aria-hidden="true" />
                  <span
                    aria-current={isLast ? 'page' : undefined}
                    className={cn(
                      'truncate rounded-md px-1.5 py-1',
                      isLast ? 'font-bold text-ink' : 'font-medium text-muted-foreground',
                    )}
                  >
                    {SEGMENT_LABELS[segment] ?? segment}
                  </span>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Link
          to="/"
          className="hidden items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-[12px] font-semibold text-[#3d4b43] transition-colors hover:border-primary/30 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          Saytga qaytish
        </Link>

        <NotificationBell />

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-haspopup="menu"
            aria-label="Admin profil menyusi"
            className="flex items-center gap-2 rounded-full border border-line bg-white py-1 pl-1 pr-2.5 transition-colors hover:border-primary/30 hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-mint text-[11px] font-extrabold text-primary">
              {initials}
            </span>
            <span className="hidden max-w-[140px] truncate text-[12px] font-semibold text-ink sm:inline">
              {displayName}
            </span>
          </button>

          {open ? (
            <div
              role="menu"
              aria-label="Profil menyusi"
              className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-line bg-white p-1.5 shadow-xl"
            >
              <div className="border-b border-line px-3 py-2.5">
                <p className="truncate text-[13px] font-bold text-ink">{displayName}</p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {user?.email ?? user?.phoneNumber ?? 'Administrator'}
                </p>
              </div>
              <MenuLink to="/admin/profile" icon={<UserRound className="h-4 w-4" />} onSelect={() => setOpen(false)}>
                My Profile
              </MenuLink>
              <MenuLink to="/admin/settings" icon={<Settings className="h-4 w-4" />} onSelect={() => setOpen(false)}>
                Settings
              </MenuLink>
              <MenuLink to="/" icon={<ExternalLink className="h-4 w-4" />} onSelect={() => setOpen(false)}>
                Return to Website
              </MenuLink>
              <button
                type="button"
                role="menuitem"
                disabled={isLoggingOut}
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-danger transition-colors hover:bg-danger-soft disabled:opacity-60"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {isLoggingOut ? 'Chiqilmoqda…' : 'Logout'}
              </button>
              {logoutError ? (
                <p role="alert" className="px-3 pb-2 text-[11px] font-medium text-danger">
                  {logoutError}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function MenuLink({
  to,
  icon,
  onSelect,
  children,
}: {
  to: string;
  icon: React.ReactNode;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <Link
      to={to}
      role="menuitem"
      onClick={onSelect}
      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-[#3d4b43] transition-colors hover:bg-subtle hover:text-primary"
    >
      {icon}
      {children}
    </Link>
  );
}
