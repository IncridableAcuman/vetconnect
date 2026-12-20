import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Headphones,
  Settings,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { displayName } from '@/entities/user/model';
import { LogoutButton } from '@/features/auth-logout/ui/LogoutButton';
import { NotificationBell } from '@/features/notifications';
import { cn } from '@/shared/lib/cn';
import { env } from '@/shared/lib/env';
import { BrandMark } from '@/shared/ui/brand-mark';

const SUPPORT_PHONE_HREF = 'tel:+998711234567';

function initials(firstName: string, lastName: string): string {
  return `${(firstName ?? '').charAt(0)}${(lastName ?? '').charAt(0)}`.toUpperCase();
}

export function DashboardTopbar() {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const firstItemRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    firstItemRef.current?.focus();

    const handlePointerDown = (event: globalThis.MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  if (!user) {
    return null;
  }

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
      <div className="flex h-[68px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          aria-label={`${env.appName} bosh sahifasi`}
          className="flex min-w-0 items-center gap-2 rounded-lg text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
        >
          <BrandMark className="h-8 w-8 shrink-0 text-primary" />
          <span className="truncate text-lg font-extrabold tracking-tight">
            {env.appName}
          </span>
        </Link>

        <div className="hidden min-w-0 lg:block">
          <nav aria-label="Bo‘limlar" className="text-[11.5px] font-medium text-muted-foreground">
            <ol className="flex items-center gap-1.5">
              <li>VetConnect</li>
              <li aria-hidden="true">/</li>
              <li className="text-[#41504a]">Panel</li>
            </ol>
          </nav>
          <p className="mt-0.5 truncate text-[15px] font-bold leading-tight text-ink">
            Bosh panel
          </p>
        </div>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <a
            href={SUPPORT_PHONE_HREF}
            className="hidden items-center gap-2 rounded-full px-3 py-2 text-[13px] font-medium text-[#3d4b43] transition-colors hover:bg-mint hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
          >
            <Headphones className="h-4 w-4" aria-hidden="true" />
            Yordam
          </a>

          <NotificationBell />

          <div ref={containerRef} className="relative">
            <button
              ref={triggerRef}
              type="button"
              aria-haspopup="true"
              aria-expanded={menuOpen}
              aria-label="Hisob menyusi"
              onClick={() => setMenuOpen((value) => !value)}
              className={cn(
                'flex items-center gap-2 rounded-full py-1 pl-1 pr-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-2.5 sm:pr-2.5',
                menuOpen ? 'bg-mint' : 'hover:bg-subtle',
              )}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-mint text-[13px] font-bold text-primary ring-1 ring-primary/15">
                {initials(user.firstName, user.lastName)}
              </span>
              <span className="hidden min-w-0 text-left md:block">
                <span className="block max-w-[160px] truncate text-[13px] font-semibold leading-tight text-ink">
                  {displayName(user)}
                </span>
                <span className="block text-[11px] leading-tight text-muted-foreground">
                  {user.roles.includes('ADMIN')
                    ? 'Administrator'
                    : user.roles.includes('PROVIDER')
                      ? 'Provayder'
                      : 'Foydalanuvchi'}
                </span>
              </span>
              <ChevronDown
                className={cn(
                  'hidden h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 md:block',
                  menuOpen && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </button>

            {menuOpen ? (
              <div
                role="group"
                aria-label="Hisob menyusi"
                className="absolute right-0 top-full z-40 mt-2 w-[248px] animate-fade-up overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-[0_24px_48px_-24px_rgba(13,43,29,0.4)]"
              >
                <div className="px-3 py-2.5">
                  <p className="truncate text-[13.5px] font-semibold text-ink">
                    {displayName(user)}
                  </p>
                  <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
                    {user.phoneNumber}
                  </p>
                  {user.roles.includes('ADMIN') ? (
                    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-mint px-2 py-0.5 text-[10.5px] font-semibold text-primary">
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      Administrator
                    </span>
                  ) : null}
                </div>

                <div className="my-1 h-px bg-line" aria-hidden="true" />

                <Link
                  ref={firstItemRef}
                  to="/profile/me"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#3d4b43] transition-colors hover:bg-subtle hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                  Mening profilim
                </Link>
                <Link
                  to="/profile/settings"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#3d4b43] transition-colors hover:bg-subtle hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  Sozlamalar
                </Link>

                <div className="my-1 h-px bg-line" aria-hidden="true" />

                <LogoutButton className="h-auto w-full justify-start gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-destructive hover:bg-danger-soft hover:text-danger" />
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
