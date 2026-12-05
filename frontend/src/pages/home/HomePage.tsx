import { useQuery } from '@tanstack/react-query';
import { useEffect, type ComponentType } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Cross,
  HeartPulse,
  Mail,
  Search,
  ShieldCheck,
  Stethoscope,
  Store,
  UserRound,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { fetchLivestock, livestockQueryKeys } from '@/entities/livestock';
import { fetchPharmacies, pharmacyQueryKeys } from '@/entities/pharmacy';
import { fetchVeterinarians, veterinarianQueryKeys } from '@/entities/veterinarian';
import { useI18n } from '@/shared/i18n';
import { scrollBehavior } from '@/shared/lib/scroll';
import { BrandMark } from '@/shared/ui/brand-mark';
import { Button } from '@/shared/ui/button';
import { Reveal } from '@/shared/ui/reveal';
import { LivestockCard } from '@/widgets/livestock-card';
import { PharmacyCard } from '@/widgets/pharmacy-card';
import { VeterinarianCard } from '@/widgets/veterinarian-card';
import { FeaturedSection } from './ui/FeaturedSection';

type ServiceKey = 'veterinarians' | 'pharmacies' | 'livestock';

type UiIcon = ComponentType<{ className?: string }>;

const FEATURED_SIZE = 3;
const FEATURED_SORT = 'createdAt,desc';

const SERVICES: readonly {
  key: ServiceKey;
  href: string;
  image: string;
  icon: UiIcon;
}[] = [
  {
    key: 'veterinarians',
    href: '/veterinarians',
    image: '/images/veterinarian.jpg',
    icon: HeartPulse,
  },
  {
    key: 'pharmacies',
    href: '/pharmacies',
    image: '/images/pharmacy.jpg',
    icon: Cross,
  },
  {
    key: 'livestock',
    href: '/livestock',
    image: '/images/cattle.jpg',
    icon: BrandMark,
  },
] as const;

export function HomePage() {
  const { t } = useI18n();
  const { hash } = useLocation();

  const veterinariansQuery = useQuery({
    queryKey: veterinarianQueryKeys.list({}, 0, FEATURED_SIZE, FEATURED_SORT),
    queryFn: () => fetchVeterinarians({}, 0, FEATURED_SIZE, FEATURED_SORT),
  });

  const pharmaciesQuery = useQuery({
    queryKey: pharmacyQueryKeys.list({}, 0, FEATURED_SIZE, FEATURED_SORT),
    queryFn: () => fetchPharmacies({}, 0, FEATURED_SIZE, FEATURED_SORT),
  });

  const livestockQuery = useQuery({
    queryKey: livestockQueryKeys.list({}, 0, FEATURED_SIZE, FEATURED_SORT),
    queryFn: () => fetchLivestock({}, 0, FEATURED_SIZE, FEATURED_SORT),
  });

  // Anchor navigation: works when landing directly on `/#section` and when the
  // navbar only changes the hash on an already-open landing page.
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(hash.slice(1));
      target?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hash]);

  const veterinarians = (veterinariansQuery.data?.items ?? []).slice(0, FEATURED_SIZE);
  const pharmacies = (pharmaciesQuery.data?.items ?? []).slice(0, FEATURED_SIZE);
  const livestock = (livestockQuery.data?.items ?? []).slice(0, FEATURED_SIZE);

  const stats = [
    {
      key: 'veterinarians' as const,
      href: '/veterinarians',
      icon: Stethoscope,
      value: veterinariansQuery.data?.totalElements,
      isLoading: veterinariansQuery.isLoading,
    },
    {
      key: 'pharmacies' as const,
      href: '/pharmacies',
      icon: Store,
      value: pharmaciesQuery.data?.totalElements,
      isLoading: pharmaciesQuery.isLoading,
    },
    {
      key: 'livestock' as const,
      href: '/livestock',
      icon: BrandMark,
      value: livestockQuery.data?.totalElements,
      isLoading: livestockQuery.isLoading,
    },
  ];
  const hasStats = stats.some((stat) => stat.value !== undefined);
  const statsLoading = stats.every((stat) => stat.isLoading);

  return (
    <div className="overflow-x-hidden bg-white">
      {/* ------------------------------- Hero ------------------------------- */}
      <section className="relative overflow-hidden bg-mint" aria-labelledby="hero-heading">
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
            <h1
              id="hero-heading"
              className="animate-fade-up text-[2.25rem] font-extrabold leading-[1.12] tracking-tight text-ink sm:text-5xl lg:text-[3.4rem]"
            >
              {t.hero.title} <span className="text-primary">{t.hero.accent}</span>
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
                <Link to="/livestock">
                  <ClipboardList className="h-[18px] w-[18px]" aria-hidden="true" />
                  {t.hero.secondaryCta}
                </Link>
              </Button>
            </div>
          </div>

          <div className="animate-fade-in pb-10 lg:hidden" style={{ animationDelay: '260ms' }}>
            <img
              src="/images/hero-cattle.jpg"
              alt={t.hero.imageAlt}
              className="h-48 w-full rounded-2xl object-cover object-[58%_center] shadow-[0_18px_40px_-28px_rgba(13,43,29,0.55)] sm:h-64"
            />
          </div>
        </div>
      </section>

      {/* ----------------------------- Services ----------------------------- */}
      <section
        id="xizmatlar"
        aria-labelledby="xizmatlar-heading"
        className="container relative z-20 -mt-12 scroll-mt-24 lg:-mt-16"
      >
        <div className="rounded-3xl border border-[#e3ebe5] bg-white p-5 shadow-[0_18px_40px_-28px_rgba(13,43,29,0.55)] sm:p-6">
          <div className="mb-5 flex flex-col gap-2 px-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="xizmatlar-heading"
                className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl"
              >
                {t.landing.servicesTitle}
              </h2>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-[#5b6a60]">
                {t.landing.servicesDescription}
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {SERVICES.map((service, index) => {
              const Icon = service.icon;
              const copy = t.services[service.key];
              return (
                <Reveal key={service.key} delay={index * 110}>
                  <article className="group flex h-full overflow-hidden rounded-2xl border border-[#e3ebe5] bg-white transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_26px_50px_-28px_rgba(13,43,29,0.55)] sm:flex-row">
                    <div className="flex flex-1 flex-col p-5">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-mint text-primary transition-transform duration-300 group-hover:scale-110">
                        <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
                      </span>
                      <h3 className="mt-3 text-[17px] font-bold text-ink">{copy.title}</h3>
                      <p className="mt-1 max-w-[210px] text-[13px] leading-snug text-muted-foreground">
                        {copy.description}
                      </p>
                      <Link
                        to={service.href}
                        className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-semibold text-primary hover:text-primary/80"
                      >
                        {copy.view}
                        <ArrowRight
                          className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </Link>
                    </div>
                    <div className="relative h-32 w-full shrink-0 overflow-hidden sm:h-auto sm:w-[44%]">
                      <img
                        src={service.image}
                        alt={copy.alt}
                        loading="lazy"
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 hidden bg-gradient-to-r from-white via-white/30 to-transparent sm:block" />
                    </div>
                  </article>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* ----------------------- Real platform counts ----------------------- */}
      {hasStats || statsLoading ? (
        <section aria-label={t.stats.ariaLabel} className="container mt-8">
          <Reveal className="rounded-2xl bg-mint px-6 py-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-ink">{t.stats.title}</h2>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-[#5b6a60]">
                  {t.stats.description}
                </p>
              </div>
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
                {stats.map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <li key={stat.key}>
                      <Link
                        to={stat.href}
                        className="group flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Icon
                          className="h-7 w-7 shrink-0 text-primary transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-110"
                          aria-hidden="true"
                        />
                        <div>
                          {stat.value === undefined ? (
                            <span
                              aria-hidden="true"
                              className="block h-6 w-12 animate-pulse rounded bg-[#dbe9df]"
                            />
                          ) : (
                            <p className="text-xl font-extrabold leading-tight text-ink sm:text-2xl">
                              {stat.value.toLocaleString('uz-UZ')}
                            </p>
                          )}
                          <p className="text-xs font-medium text-[#5b6a60]">
                            {t.stats[stat.key]}
                          </p>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </Reveal>
        </section>
      ) : null}

      {/* --------------------------- Veterinarians ------------------------- */}
      <FeaturedSection
        id="veterinarlar"
        title={t.landing.featured.veterinarians.title}
        description={t.landing.featured.veterinarians.description}
        ctaLabel={t.landing.featured.veterinarians.cta}
        ctaHref="/veterinarians"
        copy={t.landing.featured.veterinarians}
        icon={<Stethoscope className="h-[22px] w-[22px]" aria-hidden="true" />}
        isLoading={veterinariansQuery.isLoading}
        isError={veterinariansQuery.isError}
        itemCount={veterinarians.length}
        onRetry={() => void veterinariansQuery.refetch()}
        renderItems={() =>
          veterinarians.map((veterinarian) => (
            <VeterinarianCard key={veterinarian.id} veterinarian={veterinarian} />
          ))
        }
      />

      {/* ----------------------------- Pharmacies -------------------------- */}
      <FeaturedSection
        id="dorixonalar"
        title={t.landing.featured.pharmacies.title}
        description={t.landing.featured.pharmacies.description}
        ctaLabel={t.landing.featured.pharmacies.cta}
        ctaHref="/pharmacies"
        copy={t.landing.featured.pharmacies}
        icon={<Cross className="h-[22px] w-[22px]" aria-hidden="true" />}
        isLoading={pharmaciesQuery.isLoading}
        isError={pharmaciesQuery.isError}
        itemCount={pharmacies.length}
        onRetry={() => void pharmaciesQuery.refetch()}
        tone="mint"
        renderItems={() =>
          pharmacies.map((pharmacy) => (
            <PharmacyCard key={pharmacy.id} pharmacy={pharmacy} />
          ))
        }
      />

      {/* ------------------------------ Livestock -------------------------- */}
      <FeaturedSection
        id="chorva-elonlari"
        title={t.landing.featured.livestock.title}
        description={t.landing.featured.livestock.description}
        ctaLabel={t.landing.featured.livestock.cta}
        ctaHref="/livestock"
        copy={t.landing.featured.livestock}
        icon={<BrandMark className="h-[22px] w-[22px]" aria-hidden="true" />}
        isLoading={livestockQuery.isLoading}
        isError={livestockQuery.isError}
        itemCount={livestock.length}
        onRetry={() => void livestockQuery.refetch()}
        renderItems={() =>
          livestock.map((listing) => (
            <LivestockCard key={listing.id} listing={listing} />
          ))
        }
      />

      {/* --------------------------- How it works -------------------------- */}
      <section
        id="qanday-ishlaydi"
        aria-labelledby="qanday-ishlaydi-heading"
        className="scroll-mt-24 bg-mint/60 py-12 lg:py-16"
      >
        <div className="container">
          <div className="max-w-2xl">
            <span className="block h-1 w-12 rounded-full bg-primary" aria-hidden="true" />
            <h2
              id="qanday-ishlaydi-heading"
              className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-[1.7rem]"
            >
              {t.landing.howItWorks.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5b6a60] sm:text-[15px]">
              {t.landing.howItWorks.description}
            </p>
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Reveal className="h-full">
              <div className="h-full rounded-2xl border border-[#e3ebe5] bg-white p-6">
                <h3 className="flex items-center gap-2 text-lg font-bold text-ink">
                  <UserRound className="h-5 w-5 text-primary" aria-hidden="true" />
                  {t.landing.howItWorks.ownerTitle}
                </h3>
                <ol className="mt-4 space-y-3">
                  {t.landing.howItWorks.ownerSteps.map((step, index) => (
                    <li key={step} className="flex items-start gap-3 text-sm text-[#3d4b43]">
                      <span
                        aria-hidden="true"
                        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint text-xs font-bold text-primary"
                      >
                        {index + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button
                    asChild
                    variant="outline"
                    className="rounded-full border-primary/40 text-primary hover:bg-mint hover:text-primary"
                  >
                    <Link to="/livestock">{t.landing.featured.livestock.cta}</Link>
                  </Button>
                  <Button asChild variant="ghost" className="rounded-full text-primary hover:bg-mint hover:text-primary">
                    <Link to="/register">{t.actions.register}</Link>
                  </Button>
                </div>
              </div>
            </Reveal>

            <Reveal delay={120} className="h-full">
              <div className="h-full rounded-2xl border border-[#e3ebe5] bg-white p-6">
                <h3 className="flex items-center gap-2 text-lg font-bold text-ink">
                  <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
                  {t.landing.howItWorks.providerTitle}
                </h3>
                <ol className="mt-4 space-y-3">
                  {t.landing.howItWorks.providerSteps.map((step, index) => (
                    <li key={step} className="flex items-start gap-3 text-sm text-[#3d4b43]">
                      <span
                        aria-hidden="true"
                        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint text-xs font-bold text-primary"
                      >
                        {index + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>
                <div className="mt-5">
                  <Button asChild className="rounded-full bg-primary text-white hover:bg-primary/90">
                    <Link to="/provider-application">{t.landing.howItWorks.providerCta}</Link>
                  </Button>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ------------------------------ About ------------------------------ */}
      <section
        id="haqida"
        aria-labelledby="haqida-heading"
        className="container scroll-mt-24 py-12 lg:py-16"
      >
        <div className="grid items-start gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
          <Reveal>
            <span className="block h-1 w-12 rounded-full bg-primary" aria-hidden="true" />
            <h2
              id="haqida-heading"
              className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-[1.7rem]"
            >
              {t.landing.about.title}
            </h2>
            <div className="mt-3 space-y-3 text-sm leading-relaxed text-[#4f5f55] sm:text-[15px]">
              {t.landing.about.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>

            <h3 className="mt-6 text-base font-bold text-ink">
              {t.landing.about.audienceTitle}
            </h3>
            <ul className="mt-3 space-y-3">
              {t.landing.about.audience.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-[#3d4b43]">
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 fill-primary text-white"
                    aria-hidden="true"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={120}>
            <div className="rounded-2xl bg-mint p-5">
              <ul className="space-y-3">
                {t.about.benefits.map((benefit) => (
                  <li
                    key={benefit}
                    className="flex items-center gap-3 text-sm font-medium text-[#3d4b43]"
                  >
                    <CheckCircle2
                      className="h-5 w-5 shrink-0 fill-primary text-white"
                      aria-hidden="true"
                    />
                    {benefit}
                  </li>
                ))}
              </ul>

              <div className="mt-5 overflow-hidden rounded-xl">
                <img
                  src="/images/farm.jpg"
                  alt={t.about.imageAlt}
                  loading="lazy"
                  className="h-40 w-full object-cover"
                />
              </div>
              <p className="mt-4 text-lg font-bold leading-snug text-primary">
                {t.about.banner}
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ----------------------------- Contact ----------------------------- */}
      <section
        id="boglanish"
        aria-labelledby="boglanish-heading"
        className="scroll-mt-24 bg-mint/60 py-12 lg:py-16"
      >
        <div className="container">
          <div className="mx-auto max-w-3xl text-center">
            <span
              className="mx-auto block h-1 w-12 rounded-full bg-primary"
              aria-hidden="true"
            />
            <h2
              id="boglanish-heading"
              className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-[1.7rem]"
            >
              {t.landing.contact.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5b6a60] sm:text-[15px]">
              {t.landing.contact.description}
            </p>
          </div>

          <div className="mx-auto mt-6 max-w-2xl rounded-2xl border border-[#d9e7dd] bg-white p-6 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-mint text-primary">
              <Mail className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-base font-bold text-ink">
              {t.landing.contact.unavailableTitle}
            </p>
            <p className="mx-auto mt-1 max-w-xl text-sm leading-relaxed text-[#5b6a60]">
              {t.landing.contact.unavailableText}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <Button asChild className="rounded-full bg-primary text-white hover:bg-primary/90">
                <Link to="/register">{t.landing.contact.registerCta}</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="rounded-full border-primary/40 text-primary hover:bg-mint hover:text-primary"
              >
                <Link to="/provider-application">{t.landing.contact.providerCta}</Link>
              </Button>
            </div>
          </div>

        </div>
      </section>
    </div>
  );
}
