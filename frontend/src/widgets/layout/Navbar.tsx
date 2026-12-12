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
    <div ref={containerRef} className={cn('relative', className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t.nav.languageLabel}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'flex h-10 items-center gap-1.5 rounded-full border px-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          open
            ? 'border-[#cfe4d6] bg-mint text-primary'
            : 'border-transparent text-[#3d4b43] hover:border-[#e3ebe5] hover:bg-mint hover:text-primary',
        )}
      >
        <Globe className="h-4 w-4" aria-hidden="true" />
        {current?.short ?? language.toUpperCase()}
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 transition-transform duration-200',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label={t.nav.languageLabel}
          className="absolute right-0 top-full z-50 mt-2 w-44 animate-fade-up overflow-hidden rounded-xl border border-[#e3ebe5] bg-white p-1 shadow-[0_18px_40px_-20px_rgba(13,43,29,0.45)]"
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
                  'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors hover:bg-mint',
                  isSelected ? 'text-primary' : 'text-[#3d4b43]',
                )}
              >
                <span>{option.label}</span>
                {isSelected ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <span className="text-xs font-semibold text-muted-foreground">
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
        className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-primary/50 px-5 text-sm font-semibold text-primary transition-colors hover:bg-primary/5"
      >
        {t.actions.login}
      </Link>
      <Link
        to="/register"
        className="inline-flex h-11 flex-1 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary/90"
      >
        {t.actions.register}
      </Link>
    </>
  );

  return (
    <header
      className={cn(
        'sticky top-0 z-50 bg-white/95 backdrop-blur transition-shadow duration-300',
        scrolled
          ? 'border-b border-[#e8f0ea] shadow-[0_10px_30px_-24px_rgba(13,43,29,0.45)]'
          : 'border-b border-transparent',
      )}
    >
      <div className="container flex h-[72px] items-center justify-between gap-3">
        <Link
          to="/"
          onClick={handleLogoClick}
          aria-label={`${env.appName} — ${t.nav.home}`}
          className="flex items-center gap-2.5 rounded-md text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BrandMark className="h-10 w-10 text-primary" />
          <span className="text-[1.45rem] font-extrabold tracking-tight">
            {env.appName}
          </span>
        </Link>

        <nav
          aria-label={t.nav.ariaLabel}
          className="hidden items-center gap-7 xl:flex"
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
                  'relative py-1 text-[15px] font-medium transition-colors hover:text-primary',
                  active ? 'text-primary' : 'text-[#3d4b43]',
                )}
              >
                {t.nav[item.key]}
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute inset-x-0 -bottom-1 h-0.5 origin-left rounded-full bg-primary transition-transform duration-300',
                    active ? 'scale-x-100' : 'scale-x-0',
                  )}
                />
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <LanguageMenu />

          {user ? (
            <div className="hidden items-center gap-2 sm:flex">
              {hasRole(user, 'ADMIN') ? (
                <span className="hidden items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary md:inline-flex">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.actions.admin}
                </span>
              ) : null}
              {!hasRole(user, 'PROVIDER') && !hasRole(user, 'ADMIN') ? (
                <Button variant="ghost" size="sm" asChild>
                  <Link
                    to="/provider-application"
                    className="hidden rounded-full md:inline-flex"
                  >
                    {t.actions.provider}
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
            </div>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                to="/login"
                className="inline-flex h-10 items-center rounded-full border border-primary/50 px-5 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 sm:px-6"
              >
                {t.actions.login}
              </Link>
              <Link
                to="/register"
                className="inline-flex h-10 items-center rounded-full bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary/90 sm:px-6"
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
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#e3ebe5] text-[#3d4b43] transition-colors hover:bg-mint hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:hidden"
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
          className="animate-fade-up border-t border-[#e8f0ea] bg-white xl:hidden"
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
                    'rounded-lg px-3 py-2.5 text-[15px] font-medium transition-colors hover:bg-mint hover:text-primary',
                    active ? 'bg-mint/70 text-primary' : 'text-[#3d4b43]',
                  )}
                >
                  {t.nav[item.key]}
                </Link>
              );
            })}

            <div className="my-3 h-px bg-[#eef4ef]" aria-hidden="true" />

            <div className="flex flex-wrap gap-2 px-1">
              {LANGUAGES.map((option) => (
                <LanguagePill key={option.code} code={option.code} />
              ))}
            </div>

            {user ? (
              <div className="mt-3 flex flex-col gap-2 sm:hidden">
                <Link
                  to="/profile"
                  className="inline-flex h-11 items-center justify-center rounded-full border border-primary/50 px-5 text-sm font-semibold text-primary transition-colors hover:bg-primary/5"
                >
                  <UserRound className="mr-2 h-4 w-4" aria-hidden="true" />
                  {displayName(user)}
                </Link>
                <LogoutButton />
              </div>
            ) : (
              <div className="mt-3 flex gap-2 sm:hidden">
                {mobileAuthButtons}
              </div>
            )}
          </div>
        </nav>
      ) : null}
    </header>
  );
}

function LanguagePill({ code }: { code: (typeof LANGUAGES)[number]['code'] }) {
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
      onClick={() => setLanguage(option.code)}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors',
        isSelected
          ? 'border-primary/30 bg-mint text-primary'
          : 'border-[#e3ebe5] text-[#3d4b43] hover:bg-mint hover:text-primary',
      )}
    >
      <Globe className="h-3.5 w-3.5" aria-hidden="true" />
      {option.short}
    </button>
  );
}
