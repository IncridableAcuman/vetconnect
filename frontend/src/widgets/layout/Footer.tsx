import { Instagram, Send, Youtube } from 'lucide-react';
import { useI18n } from '@/shared/i18n';
import { env } from '@/shared/lib/env';
import { BrandMark } from '@/shared/ui/brand-mark';

type FooterKey = 'home' | 'veterinarians' | 'pharmacies' | 'livestock' | 'about' | 'contact';

const FOOTER_LINKS: readonly { href: string; key: FooterKey }[] = [
  { href: '/', key: 'home' },
  { href: '/#veterinarlar', key: 'veterinarians' },
  { href: '/#dorixonalar', key: 'pharmacies' },
  { href: '/#chorva-elonlari', key: 'livestock' },
  { href: '/#haqida', key: 'about' },
  { href: '/#boglanish', key: 'contact' },
] as const;

const SOCIAL_LINKS = [
  { href: 'https://t.me', key: 'telegram', icon: Send },
  { href: 'https://www.youtube.com', key: 'youtube', icon: Youtube },
  { href: 'https://www.instagram.com', key: 'instagram', icon: Instagram },
] as const;

export function Footer() {
  const { t } = useI18n();

  return (
    <footer id="boglanish" className="bg-forest text-white/75">
      <div className="container">
        <div className="flex flex-col gap-8 py-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <BrandMark className="h-10 w-10 text-white" />
            <div>
              <p className="text-xl font-extrabold tracking-tight text-white">
                {env.appName}
              </p>
              <p className="text-xs text-white/60">{t.footer.tagline}</p>
            </div>
          </div>

          <nav
            aria-label={t.footer.navLabel}
            className="flex flex-wrap gap-x-6 gap-y-2 text-sm"
          >
            {FOOTER_LINKS.map((link) => (
              <a
                key={link.key}
                href={link.href}
                className="relative transition-colors after:absolute after:-bottom-0.5 after:left-0 after:h-px after:w-full after:origin-left after:scale-x-0 after:bg-white after:transition-transform after:duration-300 hover:text-white hover:after:scale-x-100"
              >
                {t.nav[link.key]}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-4">
            {SOCIAL_LINKS.map((social) => {
              const Icon = social.icon;
              return (
                <a
                  key={social.key}
                  href={social.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={t.footer[social.key]}
                  className="text-white transition-all duration-300 hover:-translate-y-0.5 hover:opacity-70"
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </a>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-white/10 py-4 text-xs text-white/60 sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} {env.appName}. {t.footer.copyright}
          </p>
          <p>{t.footer.slogan}</p>
        </div>
      </div>
    </footer>
  );
}
