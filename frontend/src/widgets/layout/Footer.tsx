import { Instagram, Send, Youtube } from 'lucide-react';
import { BrandMark } from '@/shared/ui/brand-mark';
import { env } from '@/shared/lib/env';

const FOOTER_LINKS = [
  { href: '/', label: 'Bosh sahifa' },
  { href: '/#veterinarlar', label: 'Veterinarlar' },
  { href: '/#dorixonalar', label: 'Dorixonalar' },
  { href: '/#chorva-elonlari', label: 'Chorva e’lonlari' },
  { href: '/#haqida', label: 'Haqqida' },
  { href: '/#boglanish', label: 'Bog‘lanish' },
] as const;

const SOCIAL_LINKS = [
  { href: 'https://t.me', label: 'Telegram', icon: Send },
  { href: 'https://www.youtube.com', label: 'YouTube', icon: Youtube },
  { href: 'https://www.instagram.com', label: 'Instagram', icon: Instagram },
] as const;

export function Footer() {
  return (
    <footer id="boglanish" className="bg-forest text-white/75">
      <div className="container">
        <div className="flex flex-col gap-8 py-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <BrandMark className="h-10 w-10 text-white" />
            <div>
              <p className="text-xl font-extrabold tracking-tight text-white">{env.appName}</p>
              <p className="text-xs text-white/60">Yangi imkoniyatlar – chorvachilik uchun</p>
            </div>
          </div>

          <nav aria-label="Footer navigatsiyasi" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {FOOTER_LINKS.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="transition-colors hover:text-white"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-4">
            {SOCIAL_LINKS.map((social) => {
              const Icon = social.icon;
              return (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={social.label}
                  className="text-white transition-opacity hover:opacity-70"
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </a>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-white/10 py-4 text-xs text-white/60 sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} {env.appName}. Barcha huquqlar himoyalangan.
          </p>
          <p>O‘zbekiston, biz bilan yanada rivojlanadi! 🇺🇿</p>
        </div>
      </div>
    </footer>
  );
}
