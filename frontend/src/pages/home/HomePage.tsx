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
import { BrandMark } from '@/shared/ui/brand-mark';
import { Button } from '@/shared/ui/button';

const SERVICES = [
  {
    id: 'veterinarlar',
    title: 'Veterinarlar',
    description: 'Hududingizdagi tajribali veterinarlarni toping',
    image: '/images/veterinarian.jpg',
    alt: 'Veterinar buzoqni tekshirmoqda',
    icon: HeartPulse,
  },
  {
    id: 'dorixonalar',
    title: 'Dorixonalar',
    description: 'Veterinariya dorixonalarini topib, bog‘laning',
    image: '/images/pharmacy.jpg',
    alt: 'Veterinariya dorixonasi javonlari',
    icon: Cross,
  },
  {
    id: 'chorva-elonlari',
    title: 'Chorva e’lonlari',
    description: 'Sog‘lom chorva mollarini sotib oling yoki soting',
    image: '/images/cattle.jpg',
    alt: 'Yaylovda turgan qoramol',
    icon: BrandMark,
  },
] as const;

const STATS = [
  { value: '10K+', label: 'Foydalanuvchilar', icon: Users },
  { value: '500+', label: 'Veterinarlar', icon: Stethoscope },
  { value: '300+', label: 'Dorixonalar', icon: Store },
  { value: '5K+', label: 'Chorva e’lonlari', icon: BrandMark },
] as const;

const BENEFITS = [
  'Barcha xizmatlar bir platformada',
  'Tez va qulay qidiruv',
  'Ishonchli ma’lumotlar',
] as const;

export function HomePage() {
  return (
    <div className="bg-white">
      <section className="relative overflow-hidden bg-mint">
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[60%] lg:block">
          <img
            src="/images/hero-cattle.jpg"
            alt="Yaylovda o‘tlab yurgan qoramol podasi"
            className="h-full w-full object-cover object-[58%_center]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-mint via-mint/35 to-transparent" />
        </div>

        <div className="container relative z-10">
          <div className="max-w-xl py-14 lg:py-20">
            <h1 className="text-[2.5rem] font-extrabold leading-[1.12] tracking-tight text-ink sm:text-5xl lg:text-[3.4rem]">
              VetConnect — chorvachilik uchun{' '}
              <span className="text-primary">bitta platforma</span>
            </h1>
            <p className="mt-5 max-w-md text-base font-medium leading-relaxed text-[#445049] sm:text-[1.05rem]">
              Veterinar, dorixona va chorva e’lonlarini bir joyda toping!
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button
                asChild
                className="h-12 rounded-full bg-primary px-6 text-[15px] font-semibold text-white shadow-sm hover:bg-primary/90"
              >
                <a href="#xizmatlar">
                  <Search className="h-[18px] w-[18px]" aria-hidden="true" />
                  Xizmatlarni ko‘rish
                  <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
                </a>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-12 rounded-full border-primary/40 bg-white/80 px-6 text-[15px] font-semibold text-primary hover:bg-white hover:text-primary"
              >
                <a href="#haqida">
                  <PlayCircle className="h-[18px] w-[18px]" aria-hidden="true" />
                  Qanday ishlaydi?
                </a>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section id="xizmatlar" aria-label="Asosiy xizmatlar" className="container relative z-20 -mt-12 lg:-mt-16">
        <div className="grid gap-4 md:grid-cols-3">
          {SERVICES.map((service) => {
            const Icon = service.icon;
            return (
              <article
                key={service.id}
                id={service.id}
                className="flex overflow-hidden rounded-2xl border border-[#e3ebe5] bg-white shadow-[0_18px_40px_-28px_rgba(13,43,29,0.55)] sm:flex-row"
              >
                <div className="flex flex-1 flex-col p-5">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-mint text-primary">
                    <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
                  </span>
                  <h2 className="mt-3 text-[17px] font-bold text-ink">{service.title}</h2>
                  <p className="mt-1 max-w-[210px] text-[13px] leading-snug text-muted-foreground">
                    {service.description}
                  </p>
                  <a
                    href={`#${service.id}`}
                    className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-semibold text-primary hover:text-primary/80"
                  >
                    Ko‘rish
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
                <div className="relative h-32 w-full shrink-0 sm:h-auto sm:w-[44%]">
                  <img
                    src={service.image}
                    alt={service.alt}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 hidden bg-gradient-to-r from-white via-white/30 to-transparent sm:block" />
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-label="Platforma statistikasi" className="container mt-5">
        <div className="grid grid-cols-2 gap-y-6 rounded-2xl bg-mint px-6 py-6 md:grid-cols-4 md:divide-x md:divide-[#d6e6da]">
          {STATS.map((stat) => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="flex items-center gap-3 md:justify-center md:px-4">
                <Icon className="h-8 w-8 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <p className="text-xl font-extrabold leading-tight text-ink sm:text-2xl">{stat.value}</p>
                  <p className="text-xs font-medium text-[#5b6a60]">{stat.label}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section id="haqida" className="container py-14 lg:py-16">
        <div className="grid items-center gap-8 lg:grid-cols-[1.05fr_1fr_1.15fr] lg:gap-10">
          <div>
            <span className="block h-1 w-12 rounded-full bg-primary" aria-hidden="true" />
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-[1.7rem]">
              Nega aynan VetConnect?
            </h2>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#5b6a60]">
              Biz chorvachilik sohasida zamonaviy texnologiyalarni joriy etib, sizga qulay
              va ishonchli xizmat taqdim etamiz.
            </p>
          </div>

          <ul className="space-y-3">
            {BENEFITS.map((benefit) => (
              <li key={benefit} className="flex items-center gap-3 text-sm font-medium text-[#3d4b43]">
                <CheckCircle2 className="h-5 w-5 shrink-0 fill-primary text-white" aria-hidden="true" />
                {benefit}
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-4 rounded-2xl bg-mint p-3">
            <img
              src="/images/farm.jpg"
              alt="Fermer xo‘jaligi tasviri"
              className="h-24 w-36 shrink-0 rounded-xl object-cover sm:h-28 sm:w-44"
            />
            <p className="text-lg font-bold leading-snug text-primary">
              Birgalikda chorvachilikni rivojlantiramiz!
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
