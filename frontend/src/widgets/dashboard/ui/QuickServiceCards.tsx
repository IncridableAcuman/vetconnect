import { ArrowRight, HeartPulse, PawPrint, Pill } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { DashboardIcon } from '../model/navigation';

interface QuickService {
  key: string;
  title: string;
  description: string;
  href: string;
  icon: DashboardIcon;
}

const QUICK_SERVICES: readonly QuickService[] = [
  {
    key: 'veterinarians',
    title: 'Veterinarlar',
    description: 'Malakali veterinariya mutaxassislarini toping.',
    href: '/#veterinarlar',
    icon: HeartPulse,
  },
  {
    key: 'pharmacies',
    title: 'Dorixonalar',
    description: 'Veterinariya dorixonalari va dori vositalari.',
    href: '/#dorixonalar',
    icon: Pill,
  },
  {
    key: 'livestock',
    title: 'Chorva e’lonlari',
    description: 'Sotuvdagi chorva mollarini ko‘rib chiqing.',
    href: '/#chorva-elonlari',
    icon: PawPrint,
  },
] as const;

export function QuickServiceCards() {
  return (
    <section aria-labelledby="services-heading">
      <div className="mb-2.5 flex items-end justify-between gap-3">
        <div>
          <h2
            id="services-heading"
            className="text-[15px] font-bold tracking-tight text-ink"
          >
            Xizmatlar
          </h2>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">
            Kerakli bo‘limni bir bosishda oching
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {QUICK_SERVICES.map((service) => {
          const Icon = service.icon;

          return (
            <Link
              key={service.key}
              to={service.href}
              className="group flex flex-col rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(13,43,29,0.04)] transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_18px_36px_-26px_rgba(13,43,29,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-mint text-primary transition-colors duration-300 group-hover:bg-primary group-hover:text-white">
                <Icon className="h-[20px] w-[20px]" aria-hidden="true" />
              </span>
              <h3 className="mt-3 text-[14px] font-bold text-ink">
                {service.title}
              </h3>
              <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                {service.description}
              </p>
              <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-semibold text-primary">
                Ko‘rish
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
