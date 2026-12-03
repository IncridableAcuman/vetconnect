import { Leaf, ShieldCheck, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { displayName, hasRole } from '@/entities/user/model';
import { LogoutButton } from '@/features/auth-logout/ui/LogoutButton';
import { Button } from '@/shared/ui/button';
import { env } from '@/shared/lib/env';

const NAV_ITEMS = [
  { href: '#veterinarians', label: 'Veterinarlar' },
  { href: '#pharmacies', label: 'Dorixonalar' },
  { href: '#livestock', label: 'Chorva bozori' },
] as const;

export function Navbar() {
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="container flex h-16 items-center justify-between gap-4">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Leaf className="h-5 w-5" aria-hidden="true" />
          </span>
          <span>{env.appName}</span>
        </Link>

        <nav aria-label="Asosiy navigatsiya" className="hidden items-center gap-6 md:flex">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              {hasRole(user, 'ADMIN') ? (
                <span className="hidden items-center gap-1.5 rounded-md border border-primary/20 bg-primary/5 px-2.5 py-1.5 text-xs font-medium text-primary sm:inline-flex">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Administrator
                </span>
              ) : null}
              {!hasRole(user, 'PROVIDER') && !hasRole(user, 'ADMIN') ? (
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/provider-application" className="hidden sm:inline-flex">
                    Provayder bo‘lish
                  </Link>
                </Button>
              ) : null}
              <Button variant="outline" size="sm" asChild>
                <Link to="/profile">
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                  {displayName(user)}
                </Link>
              </Button>
              <LogoutButton />
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/login">Kirish</Link>
              </Button>
              <Button size="sm" asChild>
                <Link to="/register">Ro‘yxatdan o‘tish</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
