import { useEffect, type ComponentType } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cross,
  HeartPulse,
  PlayCircle,
  Search,
  Stethoscope,
  Store,
  Users,
} from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useI18n } from '@/shared/i18n';
import { cn } from '@/shared/lib/cn';
import { BrandMark } from '@/shared/ui/brand-mark';
import { Button } from '@/shared/ui/button';
import { Reveal } from '@/shared/ui/reveal';

type ServiceKey = 'veterinarians' | 'pharmacies' | 'livestock';

type UiIcon = ComponentType<{ className?: string }>;

const SERVICES: readonly {
  id: string;
  key: ServiceKey;
  image: string;
  icon: UiIcon;
}[] = [
  {
    id: 'veterinarlar',
    key: 'veterinarians',
    image: '/images/veterinarian.jpg',
    icon: HeartPulse,
  },
  {
    id: 'dorixonalar',
    key: 'pharmacies',
    image: '/images/pharmacy.jpg',
    icon: Cross,
  },
  {
    id: 'chorva-elonlari',
    key: 'livestock',
    image: '/images/cattle.jpg',
    icon: BrandMark,
  },
] as const;

type StatKey = 'users' | 'veterinarians' | 'pharmacies' | 'livestock';

const STATS: readonly { value: string; key: StatKey; icon: UiIcon }[] = [
  { value: '10K+', key: 'users', icon: Users },
  { value: '500+', key: 'veterinarians', icon: Stethoscope },
  { value: '300+', key: 'pharmacies', icon: Store },
  { value: '5K+', key: 'livestock', icon: BrandMark },
] as const;

export function HomePage() {
  const { t } = useI18n();
  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) {
      return;
    }

    const target = document.getElementById(hash.slice(1));
    if (!target) {
      return;
    }

    const frame = window.requestAnimationFrame(() =>
      target.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
    return () => window.cancelAnimationFrame(frame);
  }, [hash]);

  return (
    <div className="overflow-x-hidden bg-white">
      <section className="relative overflow-hidden bg-mint">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-10 h-64 w-64 animate-float rounded-full bg-primary/5 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/3 h-48 w-48 animate-float-slow rounded-full bg-primary/10 blur-3xl"
        />

        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[60%] animate-fade-in lg:block">
          <img
            src="/images/hero-cattle.jpg"
            alt={t.hero.imageAlt}
            className="h-full w-full object-cover object-[58%_center]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-mint via-mint/35 to-transparent" />
        </div>

        <div className="container relative z-10">
          <div className="max-w-xl py-14 lg:py-20">
            <h1 className="animate-fade-up text-[2.25rem] font-extrabold leading-[1.12] tracking-tight text-ink sm:text-5xl lg:text-[3.4rem]">
              {t.hero.title}{' '}
              <span className="text-primary">{t.hero.accent}</span>
            </h1>
            <p
              className="mt-5 max-w-md animate-fade-up text-base font-medium leading-relaxed text-[#445049] sm:text-[1.05rem]"
              style={{ animationDelay: '120ms' }}
            >
              {t.hero.description}
            </p>
            <div
              className="mt-8 flex animate-fade-up flex-wrap items-center gap-3"
              style={{ animationDelay: '220ms' }}
            >
              <Button
                asChild
                className="h-12 rounded-full bg-primary px-6 text-[15px] font-semibold text-white shadow-sm transition-transform duration-300 hover:-translate-y-0.5 hover:bg-primary/90 active:translate-y-0"
              >
                <a href="#xizmatlar">
                  <Search className="h-[18px] w-[18px]" aria-hidden="true" />
                  {t.hero.primaryCta}
                  <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
                </a>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-12 rounded-full border-primary/40 bg-white/80 px-6 text-[15px] font-semibold text-primary transition-transform duration-300 hover:-translate-y-0.5 hover:bg-white hover:text-primary active:translate-y-0"
              >
                <a href="#haqida">
                  <PlayCircle className="h-[18px] w-[18px]" aria-hidden="true" />
                  {t.hero.secondaryCta}
                </a>
              </Button>
            </div>
          </div>

          <div
            className="animate-fade-in pb-10 lg:hidden"
            style={{ animationDelay: '260ms' }}
          >
            <img
              src="/images/hero-cattle.jpg"
              alt={t.hero.imageAlt}
              className="h-48 w-full rounded-2xl object-cover object-[58%_center] shadow-[0_18px_40px_-28px_rgba(13,43,29,0.55)] sm:h-64"
            />
          </div>
        </div>
      </section>

      <section
        id="xizmatlar"
        aria-label={t.services.ariaLabel}
        className="container relative z-20 -mt-12 lg:-mt-16"
      >
        <div className="grid gap-4 md:grid-cols-3">
          {SERVICES.map((service, index) => {
            const Icon = service.icon;
            const copy = t.services[service.key];
            return (
              <Reveal key={service.id} delay={index * 110}>
                <article
                  id={service.id}
                  className="group flex h-full overflow-hidden rounded-2xl border border-[#e3ebe5] bg-white shadow-[0_18px_40px_-28px_rgba(13,43,29,0.55)] transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_26px_50px_-28px_rgba(13,43,29,0.55)] sm:flex-row"
                >
                  <div className="flex flex-1 flex-col p-5">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-mint text-primary transition-transform duration-300 group-hover:scale-110">
                      <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
                    </span>
                    <h2 className="mt-3 text-[17px] font-bold text-ink">
                      {copy.title}
                    </h2>
                    <p className="mt-1 max-w-[210px] text-[13px] leading-snug text-muted-foreground">
                      {copy.description}
                    </p>
                    <a
                      href={`#${service.id}`}
                      className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-semibold text-primary hover:text-primary/80"
                    >
                      {copy.view}
                      <ArrowRight
                        className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </a>
                  </div>
                  <div className="relative h-32 w-full shrink-0 overflow-hidden sm:h-auto sm:w-[44%]">
                    <img
                      src={service.image}
                      alt={copy.alt}
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 hidden bg-gradient-to-r from-white via-white/30 to-transparent sm:block" />
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </section>

      <section aria-label={t.stats.ariaLabel} className="container mt-5">
        <Reveal className="grid grid-cols-2 gap-y-6 rounded-2xl bg-mint px-6 py-6 md:grid-cols-4 md:divide-x md:divide-[#d6e6da]">
          {STATS.map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.key}
                className="group flex items-center gap-3 md:justify-center md:px-4"
              >
                <Icon
                  className="h-8 w-8 shrink-0 text-primary transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-110"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xl font-extrabold leading-tight text-ink sm:text-2xl">
                    {stat.value}
                  </p>
                  <p className="text-xs font-medium text-[#5b6a60]">
                    {t.stats[stat.key]}
                  </p>
                </div>
              </div>
            );
          })}
        </Reveal>
      </section>

      <section id="haqida" className="container py-14 lg:py-16">
        <div className="grid items-center gap-8 lg:grid-cols-[1.05fr_1fr_1.15fr] lg:gap-10">
          <Reveal>
            <span
              className="block h-1 w-12 rounded-full bg-primary"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-[1.7rem]">
              {t.about.title}
            </h2>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#5b6a60]">
              {t.about.description}
            </p>
          </Reveal>

          <Reveal delay={120}>
            <ul className="space-y-3">
              {t.about.benefits.map((benefit, index) => (
                <li
                  key={benefit}
                  className={cn(
                    'flex items-center gap-3 text-sm font-medium text-[#3d4b43] transition-transform duration-300 hover:translate-x-1',
                  )}
                  style={{ transitionDelay: `${index * 40}ms` }}
                >
                  <CheckCircle2
                    className="h-5 w-5 shrink-0 fill-primary text-white"
                    aria-hidden="true"
                  />
                  {benefit}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={220}>
            <div className="group flex items-center gap-4 rounded-2xl bg-mint p-3 transition-shadow duration-300 hover:shadow-[0_18px_40px_-28px_rgba(13,43,29,0.55)]">
              <img
                src="/images/farm.jpg"
                alt={t.about.imageAlt}
                className="h-24 w-36 shrink-0 rounded-xl object-cover transition-transform duration-500 group-hover:scale-[1.03] sm:h-28 sm:w-44"
              />
              <p className="text-lg font-bold leading-snug text-primary">
                {t.about.banner}
              </p>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
