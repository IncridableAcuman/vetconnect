import { Leaf } from 'lucide-react';
import { Link } from 'react-router-dom';
import { env } from '@/shared/lib/env';

const NAV_ITEMS = [
  { href: '#veterinarians', label: 'Veterinarlar' },
  { href: '#pharmacies', label: 'Dorixonalar' },
  { href: '#livestock', label: 'Chorva bozori' },
] as const;

export function Navbar() {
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
          <span className="rounded-md border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary">
            O&apos;zbekiston
          </span>
        </div>
      </div>
    </header>
  );
}
