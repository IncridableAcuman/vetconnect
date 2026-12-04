import { CheckCircle2, Eye, Info, PawPrint, Phone } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import type { DashboardIcon } from '../model/navigation';

export interface ActivityMetric {
  key: string;
  label: string;
  /** `null` means the backend does not expose this number yet. */
  value: number | null;
  icon: DashboardIcon;
  tone: 'green' | 'blue' | 'amber' | 'violet';
}

const TONE_CLASSES: Record<ActivityMetric['tone'], string> = {
  green: 'bg-success-soft text-success',
  blue: 'bg-info-soft text-info',
  amber: 'bg-warning-soft text-warning',
  violet: 'bg-[#eee9fd] text-[#6d3fd4]',
};

const DEFAULT_METRICS: readonly ActivityMetric[] = [
  { key: 'listings', label: 'Mening e’lonlarim', value: null, icon: PawPrint, tone: 'green' },
  { key: 'views', label: 'Ko‘rishlar', value: null, icon: Eye, tone: 'blue' },
  { key: 'contacts', label: 'Bog‘lanishlar', value: null, icon: Phone, tone: 'violet' },
  { key: 'approved', label: 'Tasdiqlangan', value: null, icon: CheckCircle2, tone: 'amber' },
] as const;

const numberFormatter = new Intl.NumberFormat('uz-UZ');

interface ActivityOverviewProps {
  /** Replace with API data once the statistics endpoint exists. */
  metrics?: readonly ActivityMetric[];
}

export function ActivityOverview({ metrics = DEFAULT_METRICS }: ActivityOverviewProps) {
  const hasAnyValue = metrics.some((metric) => metric.value !== null);

  return (
    <section
      aria-labelledby="activity-heading"
      className="rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(13,43,29,0.04)] sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2
            id="activity-heading"
            className="text-[15px] font-bold tracking-tight text-ink"
          >
            Mening faoliyatim
          </h2>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">
            E’lonlar, ko‘rishlar va bog‘lanishlar bo‘yicha jamlanma
          </p>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon;

          return (
            <div
              key={metric.key}
              className="flex min-w-0 items-center gap-2.5 rounded-xl border border-line/80 bg-subtle px-3 py-2.5"
            >
              <span
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                  TONE_CLASSES[metric.tone],
                )}
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <dt className="truncate text-[11px] font-medium text-muted-foreground">
                  {metric.label}
                </dt>
                <dd className="mt-0.5 text-[17px] font-extrabold leading-none text-ink">
                  {metric.value === null ? (
                    <span aria-label="Ma’lumot mavjud emas">—</span>
                  ) : (
                    numberFormatter.format(metric.value)
                  )}
                </dd>
              </div>
            </div>
          );
        })}
      </dl>

      <p className="mt-3.5 flex items-start gap-2 rounded-xl bg-subtle px-3 py-2.5 text-[11.5px] leading-relaxed text-[#4c5a51]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        {hasAnyValue
          ? 'Ko‘rsatkichlar hisobingiz ma’lumotlari asosida yangilanadi.'
          : 'Bu ko‘rsatkichlar backend tomonidan hali taqdim etilmaydi. Statistika ulangach, ular shu yerda avtomatik ko‘rinadi.'}
      </p>
    </section>
  );
}
