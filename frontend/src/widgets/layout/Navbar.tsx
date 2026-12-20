import { useEffect, useRef, useState, type MouseEvent } from 'react';
import {
  Check,
  ChevronDown,
  Globe,
  Menu,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { displayName, hasRole } from '@/entities/user/model';
import { LogoutButton } from '@/features/auth-logout/ui/LogoutButton';
import { NotificationBell } from '@/features/notifications';
import { LANGUAGES, useI18n } from '@/shared/i18n';
import { cn } from '@/shared/lib/cn';
import { env } from '@/shared/lib/env';
import { scrollToSection, scrollToTop } from '@/shared/lib/scroll';
import { BrandMark } from '@/shared/ui/brand-mark';
import { Button } from '@/shared/ui/button';

type NavKey =
  | 'home'
  | 'veterinarians'
  | 'pharmacies'
  | 'livestock'
  | 'about'
  | 'contact';

const NAV_ITEMS: readonly { key: NavKey; hash: string }[] = [
  { key: 'home', hash: '' },
  { key: 'veterinarians', hash: 'veterinarlar' },
  { key: 'pharmacies', hash: 'dorixonalar' },
  { key: 'livestock', hash: 'chorva-elonlari' },
  { key: 'about', hash: 'haqida' },
  { key: 'contact', hash: 'boglanish' },
] as const;

function LanguageMenu({ className }: { className?: string }) {
  const { language, setLanguage, t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: globalThis.MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const current = LANGUAGES.find((option) => option.code === language);

  return (
    <div ref={containerRef} className={cn('relative shrink-0', className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t.nav.languageLabel}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border px-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          open
            ? 'border-primary/30 bg-mint text-primary'
            : 'border-transparent text-[#3d4b43] hover:border-border hover:bg-subtle hover:text-primary',
        )}
      >
        <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="shrink-0">{current?.short ?? language.toUpperCase()}</span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 shrink-0 transition-transform duration-200',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label={t.nav.languageLabel}
          className="absolute right-0 top-full z-50 mt-2 w-48 animate-fade-up overflow-hidden rounded-xl border border-line bg-white p-1 shadow-[0_24px_48px_-24px_rgba(13,43,29,0.12)]"
        >
          {LANGUAGES.map((option) => {
            const isSelected = option.code === language;
            return (
              <button
                key={option.code}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  setLanguage(option.code);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors',
                  isSelected
                    ? 'text-primary'
                    : 'text-[#3d4b43] hover:bg-mint hover:text-primary',
                )}
              >
                <span>{option.label}</span>
                {isSelected ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    {option.short}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function Navbar() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 8);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const activeHash = hash.replace('#', '');

  const handleNavigate = (event: MouseEvent<HTMLAnchorElement>, target: string) => {
    setMobileOpen(false);

    if (pathname !== '/') {
      // Let the router navigate to `/#section`; HomePage scrolls after mount.
      return;
    }

    event.preventDefault();

    if (!target) {
      scrollToTop();
      navigate('/', { replace: true });
      return;
    }

    scrollToSection(target);
    navigate(`/#${target}`, { replace: true });
  };

  /** The brand always returns to the landing page, scrolling to the top in place. */
  const handleLogoClick = (event: MouseEvent<HTMLAnchorElement>) => {
    setMobileOpen(false);
    if (pathname !== '/') {
      return;
    }
    event.preventDefault();
    scrollToTop();
    navigate('/', { replace: true });
  };

  const isActive = (target: string) =>
    pathname === '/' &&
    (target ? activeHash === target : activeHash === '');

  const mobileAuthButtons = (
    <>
      <Link
        to="/login"
        className="inline-flex h-11 w-full items-center justify-center rounded-full border border-primary/50 px-5 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {t.actions.login}
      </Link>
      <Link
        to="/register"
        className="inline-flex h-11 w-full items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {t.actions.register}
      </Link>
    </>
  );

  return (
    <header
      className={cn(
        'sticky top-0 z-50 border-b border-line bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/[0.94]',
        scrolled
          ? 'shadow-[0_10px_30px_-24px_rgba(13,43,29,0.10)]'
          : '',
      )}
    >
      <div className="container flex h-[68px] items-center justify-between gap-1.5 lg:gap-3">
          <Link
            to="/"
            onClick={handleLogoClick}
            aria-label={`${env.appName} — ${t.nav.home}`}
            className="shrink-0 flex items-center gap-2 rounded-lg py-1.5 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandMark className="h-8 w-8 shrink-0 text-primary" />
            <span className="whitespace-nowrap text-base font-extrabold tracking-tight sm:text-lg">
              {env.appName}
            </span>
          </Link>

        <nav
          aria-label={t.nav.ariaLabel}
          className="hidden xl:flex items-center gap-3"
        >
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.hash);
            return (
              <Link
                key={item.key}
                to={item.hash ? `/#${item.hash}` : '/'}
                onClick={(event) => handleNavigate(event, item.hash)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex items-center whitespace-nowrap rounded-sm px-2 py-2 text-[12.5px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 xl:px-3 xl:text-[13px]',
                  active
                    ? 'text-primary'
                    : 'text-[#3d4b43]/85 hover:text-primary',
                )}
              >
                {t.nav[item.key]}
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute bottom-0 left-1/2 -translate-x-1/2 w-2 h-[2px] rounded-full bg-primary scale-x-0 transition-transform duration-200',
                    active && 'scale-x-100',
                  )}
                />
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <LanguageMenu />

          {user ? (
            <div className="hidden xl:flex items-center gap-3">
              <NotificationBell />
              {hasRole(user, 'ADMIN') ? (
                <span
                  className="hidden xl:inline-flex shrink-0 items-center gap-1.5 rounded-full bg-mint px-2.5 py-1 text-[11px] font-semibold text-primary"
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {t.actions.admin}
                </span>
              ) : null}
              {!hasRole(user, 'PROVIDER') && !hasRole(user, 'ADMIN') ? (
                <Button
                  variant="ghost"
                  size="sm"
                  asChild
                  className="hidden xl:inline-flex shrink-0 rounded-full text-[12px]"
                >
                  <Link
                    to="/provider-application"
                    className="min-w-[fit]"
                  >
                    {t.actions.provider}
                  </Link>
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                asChild
                className="rounded-full shrink-0 min-w-[fit] text-[12.5px]"
              >
                <Link
                  to="/profile"
                  title={displayName(user)}
                  className="flex items-center gap-2"
                >
                  <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-[160px]">
                    {displayName(user)}
                  </span>
                </Link>
              </Button>
              <LogoutButton
                className="shrink-0 text-[12.5px] font-medium text-destructive hover:bg-danger-soft hover:text-danger"
              />
            </div>
          ) : (
            <div className="hidden xl:flex items-center gap-3">
              <Link
                to="/login"
                className="flex h-9 items-center justify-center whitespace-nowrap rounded-full border border-primary/50 px-4 text-[12.5px] font-medium text-primary transition-colors hover:bg-primary/5"
              >
                {t.actions.login}
              </Link>
              <Link
                to="/register"
                className="flex h-9 items-center justify-center whitespace-nowrap rounded-full bg-primary px-4 text-[12.5px] font-semibold text-white transition-colors hover:bg-primary/90"
              >
                {t.actions.register}
              </Link>
            </div>
          )}

          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            aria-label={mobileOpen ? t.nav.closeMenu : t.nav.openMenu}
            onClick={() => setMobileOpen((value) => !value)}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line text-[#3d4b43] transition-colors hover:bg-subtle hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 xl:hidden"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <nav
          id="mobile-navigation"
          aria-label={t.nav.ariaLabel}
          className="animate-fade-up border-t border-line bg-white xl:hidden"
        >
          <div className="container flex flex-col py-3">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.hash);
              return (
                <Link
                  key={item.key}
                  to={item.hash ? `/#${item.hash}` : '/'}
                  onClick={(event) => handleNavigate(event, item.hash)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'block rounded-lg px-4 py-3 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                    active
                      ? 'bg-mint text-primary'
                      : 'text-[#3d4b43] hover:bg-subtle hover:text-primary',
                  )}
                >
                  {t.nav[item.key]}
                </Link>
              );
            })}

            <div className="my-3 h-px bg-line" aria-hidden="true" />

            <div className="flex flex-wrap gap-2 px-3 py-2">
              {LANGUAGES.map((option) => (
                <LanguagePill
                  key={option.code}
                  code={option.code}
                  onClose={() => setMobileOpen(false)}
                />
              ))}
            </div>

            {user ? (
              <div className="mt-3 flex flex-col gap-2">
                <Link
                  to="/profile/notifications"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-11 w-full items-center justify-center rounded-full border border-primary/50 px-5 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {t.notifications.viewAll}
                </Link>
                <Link
                  to="/profile"
                  className="flex h-11 w-full items-center justify-center rounded-full border border-primary/50 px-5 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <UserRound className="mr-2 h-4 w-4" aria-hidden="true" />
                  {displayName(user)}
                </Link>
                <LogoutButton
                  className="w-full justify-center text-destructive hover:bg-danger-soft hover:text-danger"
                />
              </div>
            ) : (
              <div className="mt-3 flex flex-col gap-2">
                {mobileAuthButtons}
              </div>
            )}
          </div>
        </nav>
      ) : null}
    </header>
  );
}

function LanguagePill({
  code,
  onClose,
}: {
  code: (typeof LANGUAGES)[number]['code'];
  onClose?: () => void;
}) {
  const { language, setLanguage } = useI18n();
  const option = LANGUAGES.find((item) => item.code === code);
  if (!option) {
    return null;
  }

  const isSelected = language === option.code;

  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={() => {
        setLanguage(option.code);
        onClose?.();
      }}
      className={cn(
        'inline-flex h-11 items-center justify-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        isSelected
          ? 'border-primary/30 bg-mint text-primary'
          : 'border-line text-[#3d4b43] hover:bg-subtle hover:text-primary',
      )}
    >
      <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {option.short}
    </button>
  );
}
