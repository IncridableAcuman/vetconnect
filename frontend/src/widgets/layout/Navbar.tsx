import { ChevronDown, Globe, ShieldCheck, UserRound } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { displayName, hasRole } from '@/entities/user/model';
import { LogoutButton } from '@/features/auth-logout/ui/LogoutButton';
import { BrandMark } from '@/shared/ui/brand-mark';
import { Button } from '@/shared/ui/button';
import { env } from '@/shared/lib/env';

const NAV_ITEMS = [
  { href: '/', label: 'Bosh sahifa' },
  { href: '/#veterinarlar', label: 'Veterinarlar' },
  { href: '/#dorixonalar', label: 'Dorixonalar' },
  { href: '/#chorva-elonlari', label: 'Chorva e’lonlari' },
  { href: '/#haqida', label: 'Haqqida' },
  { href: '/#boglanish', label: 'Bog‘lanish' },
] as const;

export function Navbar() {
  const { user } = useAuth();
  const { pathname } = useLocation();

  return (
    <header className="sticky top-0 z-50 bg-white">
      <div className="container flex h-[72px] items-center justify-between gap-4">
        <Link
          to="/"
          className="flex items-center gap-2.5 rounded-md text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BrandMark className="h-10 w-10 text-primary" />
          <span className="text-[1.45rem] font-extrabold tracking-tight">{env.appName}</span>
        </Link>

        <nav aria-label="Asosiy navigatsiya" className="hidden items-center gap-7 lg:flex">
          {NAV_ITEMS.map((item) => {
            const isCurrent = item.href === '/' && pathname === '/';
            const className = `relative py-1 text-[15px] font-medium transition-colors hover:text-primary ${
              isCurrent ? 'text-primary' : 'text-[#3d4b43]'
            }`;

            return isCurrent ? (
              <Link key={item.href} to={item.href} className={className} aria-current="page">
                {item.label}
                <span className="absolute inset-x-0 -bottom-1 h-0.5 rounded-full bg-primary" aria-hidden="true" />
              </Link>
            ) : (
              <a key={item.href} href={item.href} className={className}>
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <span className="hidden items-center gap-1.5 text-sm font-medium text-[#3d4b43] sm:flex">
            <Globe className="h-4 w-4" aria-hidden="true" />
            UZ
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </span>

          {user ? (
            <>
              {hasRole(user, 'ADMIN') ? (
                <span className="hidden items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary sm:inline-flex">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Administrator
                </span>
              ) : null}
              {!hasRole(user, 'PROVIDER') && !hasRole(user, 'ADMIN') ? (
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/provider-application" className="hidden rounded-full sm:inline-flex">
                    Provayder bo‘lish
                  </Link>
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                asChild
                className="rounded-full border-primary/50 text-primary hover:bg-primary/5 hover:text-primary"
              >
                <Link to="/profile">
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                  {displayName(user)}
                </Link>
              </Button>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex h-10 items-center rounded-full border border-primary/50 px-5 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 sm:px-6"
              >
                Kirish
              </Link>
              <Link
                to="/register"
                className="inline-flex h-10 items-center rounded-full bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary/90 sm:px-6"
              >
                Ro‘yxatdan o‘tish
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
