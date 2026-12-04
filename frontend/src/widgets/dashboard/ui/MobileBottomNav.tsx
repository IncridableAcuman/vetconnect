import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/shared/lib/cn';
import { isNavItemActive, MOBILE_NAV_ITEMS } from '../model/navigation';

export function MobileBottomNav() {
  const { pathname, hash } = useLocation();

  return (
    <nav
      aria-label="Mobil panel navigatsiyasi"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="flex items-stretch">
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isNavItemActive(item, pathname, hash);

          return (
            <li key={item.key} className="flex-1">
              <Link
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[10.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  active
                    ? 'text-primary'
                    : 'text-[#5b6a60] hover:bg-subtle hover:text-primary',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute inset-x-4 top-0 h-0.5 rounded-full bg-primary transition-opacity',
                    active ? 'opacity-100' : 'opacity-0',
                  )}
                />
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="max-w-full truncate">
                  {item.mobileLabel ?? item.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
