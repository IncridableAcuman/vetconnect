import { useQuery } from '@tanstack/react-query';
import { useEffect, type ComponentType } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  Cross,
  Mail,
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
import { cn } from '@/shared/lib/cn';
import { scrollBehavior } from '@/shared/lib/scroll';
import { BrandMark } from '@/shared/ui/brand-mark';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Reveal } from '@/shared/ui/reveal';
import { LivestockCard } from '@/widgets/livestock-card';
import { PharmacyCard } from '@/widgets/pharmacy-card';
import { VeterinarianCard } from '@/widgets/veterinarian-card';
import { FeaturedSection } from './ui/FeaturedSection';
import { FeaturedLivestockSection } from './ui/FeaturedLivestockSection';

type ServiceKey = 'veterinarians' | 'pharmacies' | 'livestock';

type UiIcon = ComponentType<{ className?: string }>;

const FEATURED_SIZE = 3;
/** Four cards fill the 4-column row on wide screens; the same page also feeds the counts. */
const FEATURED_LIVESTOCK_SIZE = 4;
const FEATURED_SORT = 'createdAt,desc';

const SERVICES: readonly {
  key: ServiceKey;
  href: string;
  icon: UiIcon;
  iconBg: string;
  iconColor: string;
}[] = [
  {
    key: 'veterinarians',
    href: '/veterinarians',
    icon: Stethoscope,
    iconBg: 'bg-mint',
    iconColor: 'text-primary',
  },
  {
    key: 'pharmacies',
    href: '/pharmacies',
    icon: Building2,
    iconBg: 'bg-info-soft',
    iconColor: 'text-info',
  },
  {
    key: 'livestock',
    href: '/livestock',
    icon: BrandMark,
    iconBg: 'bg-warning-soft',
    iconColor: 'text-warning',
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
    queryKey: livestockQueryKeys.list({}, 0, FEATURED_LIVESTOCK_SIZE, FEATURED_SORT),
    queryFn: () => fetchLivestock({}, 0, FEATURED_LIVESTOCK_SIZE, FEATURED_SORT),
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
  const livestock = (livestockQuery.data?.items ?? []).slice(0, FEATURED_LIVESTOCK_SIZE);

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
        <div className="container relative z-10">
          <div className="max-w-5xl py-14 lg:py-24">
            <div className="lg:grid lg:grid-cols-2 lg:gap-10 lg:items-center">
              <div className="lg:pr-10">
                <div className="flex items-center gap-2 mb-6">
                  <Badge>{t.hero.eyebrow}</Badge>
                </div>
                <h1
                  id="hero-heading"
                  className="text-4xl font-extrabold leading-[1.12] tracking-tight text-ink sm:text-5xl lg:text-6xl"
                >
                  {t.hero.title} <span className="text-primary">{t.hero.accent}</span>
                </h1>
                <p className="mt-6 max-w-lg text-lg leading-relaxed text-[#445049] sm:text-xl">
                  {t.hero.description}
                </p>
                <div className="mt-10 flex flex-col sm:flex-row gap-4">
                  <Button
                    asChild
                    className="w-full sm:w-auto h-12 rounded-full bg-primary px-6 text-sm font-semibold text-white shadow-sm hover:bg-primary/90"
                  >
                    <Link to="/veterinarians">
                      <Stethoscope className="h-5 w-5 shrink-0" aria-hidden="true" />
                      {t.hero.primaryCta}
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    className="w-full sm:w-auto h-12 rounded-full border-primary/40 bg-white px-6 text-sm font-semibold text-primary shadow-sm hover:bg-mint hover:text-primary/90"
                  >
                    <Link to="/livestock">
                      <ClipboardList className="h-5 w-5 shrink-0" aria-hidden="true" />
                      {t.hero.secondaryCta}
                    </Link>
                  </Button>
                </div>
              </div>
              <div className="lg:pl-10 mt-8 lg:mt-0">
                <div className="relative h-[360px] w-full rounded-2xl overflow-hidden shadow-[0_24px_48px_-24px_rgba(13,43,29,0.10)] sm:h-[440px]">
                  <img
                    src="/images/hero-cattle.jpg"
                    alt={t.hero.imageAlt}
                    className="h-full w-full object-cover object-center"
                    loading="eager"
                    {...{ fetchpriority: 'high' }}
                    decoding="async"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------- Services ----------------------------- */}
      <section
        id="xizmatlar"
        aria-labelledby="xizmatlar-heading"
        className="scroll-mt-24 bg-white py-12 lg:py-16"
      >
        <div className="container">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary sm:text-[13px]">
              {t.landing.servicesEyebrow}
            </p>
            <h2
              id="xizmatlar-heading"
              className="mt-3 text-[1.75rem] font-extrabold leading-tight tracking-tight text-ink sm:text-4xl"
            >
              {t.landing.servicesTitle}
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#5b6a60] sm:text-base">
              {t.landing.servicesDescription}
            </p>
          </div>

          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:mt-12 lg:grid-cols-3 lg:gap-6" role="list">
            {SERVICES.map((service, index) => {
              const Icon = service.icon;
              const copy = t.services[service.key];
              return (
                <li key={service.key} className="h-full">
                  <Reveal delay={index * 110} className="h-full">
                    <Link
                      to={service.href}
                      className="group flex h-full flex-col rounded-2xl border border-line bg-white p-6 transition-[transform,border-color,box-shadow,background-color] duration-300 ease-expo hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_20px_40px_-24px_rgba(13,43,29,0.15)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:translate-y-0 active:bg-subtle sm:p-7"
                    >
                      <div
                        aria-hidden="true"
                        className={cn(
                          'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl',
                          service.iconBg,
                          service.iconColor,
                        )}
                      >
                        <Icon className="h-6 w-6" />
                      </div>
                      <h3 className="mt-5 text-xl font-bold tracking-tight text-ink">
                        {copy.title}
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#5b6a60] sm:text-[15px]">
                        {copy.description}
                      </p>
                      <span className="mt-auto inline-flex items-center gap-2 pt-6 text-sm font-semibold text-primary">
                        {copy.cta}
                        <ArrowRight
                          className="h-4 w-4 shrink-0 transition-transform duration-300 ease-expo group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </span>
                    </Link>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ----------------------- Real platform counts ----------------------- */}
      {hasStats || statsLoading ? (
        <section aria-label={t.stats.ariaLabel} className="scroll-mt-24 bg-white py-12 lg:py-16">
          <Reveal className="container">
            <div className="rounded-2xl bg-mint px-6 py-6">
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
                        className="group flex min-h-[44px] items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
            </div>
          </Reveal>
      </section>
      ) : null}

      {/* --------------------------- Veterinarians ------------------------- */}
      <FeaturedSection
        id="veterinarlar"
        eyebrow={t.landing.featured.veterinarians.eyebrow}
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
        eyebrow={t.landing.featured.pharmacies.eyebrow}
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
      <FeaturedLivestockSection
        id="chorva-elonlari"
        copy={t.landing.featured.livestock}
        ctaHref="/livestock"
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
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary sm:text-[13px]">
              {t.landing.howItWorks.eyebrow}
            </p>
            <h2
              id="qanday-ishlaydi-heading"
              className="mt-3 text-[1.75rem] font-extrabold leading-tight tracking-tight text-ink sm:text-4xl"
            >
              {t.landing.howItWorks.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#5b6a60] sm:text-base">
              {t.landing.howItWorks.description}
            </p>
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Reveal className="h-full">
              <div className="h-full rounded-2xl border border-line bg-white p-6">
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
                    className="h-11 rounded-full border-primary/40 text-primary hover:bg-mint hover:text-primary"
                  >
                    <Link to="/livestock">{t.landing.featured.livestock.cta}</Link>
                  </Button>
                  <Button asChild variant="ghost" className="h-11 rounded-full text-primary hover:bg-mint hover:text-primary">
                    <Link to="/register">{t.actions.register}</Link>
                  </Button>
                </div>
              </div>
            </Reveal>

            <Reveal delay={120} className="h-full">
              <div className="h-full rounded-2xl border border-line bg-white p-6">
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
                  <Button asChild className="h-12 rounded-full bg-primary text-white hover:bg-primary/90">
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
        className="scroll-mt-24 bg-white py-12 lg:py-16"
      >
        <div className="container grid items-start gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
          <Reveal>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary sm:text-[13px]">
              {t.landing.about.eyebrow}
            </p>
            <h2
              id="haqida-heading"
              className="mt-3 text-[1.75rem] font-extrabold leading-tight tracking-tight text-ink sm:text-4xl"
            >
              {t.landing.about.title}
            </h2>
            <div className="mt-3 space-y-3 text-sm leading-relaxed text-[#4f5f55] sm:text-base">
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
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary sm:text-[13px]">
              {t.landing.contact.eyebrow}
            </p>
            <h2
              id="boglanish-heading"
              className="mt-3 text-[1.75rem] font-extrabold leading-tight tracking-tight text-ink sm:text-4xl"
            >
              {t.landing.contact.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#5b6a60] sm:text-base">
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
              <Button asChild className="h-12 rounded-full bg-primary text-white hover:bg-primary/90">
                <Link to="/register">{t.landing.contact.registerCta}</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-11 rounded-full border-primary/40 text-primary hover:bg-mint hover:text-primary"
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
