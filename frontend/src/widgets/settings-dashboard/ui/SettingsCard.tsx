import { useId, type ReactNode } from 'react';
import type { DashboardIcon } from '@/widgets/dashboard/model/navigation';
import { cn } from '@/shared/lib/cn';

interface SettingsCardProps {
  title: string;
  description?: string;
  icon: DashboardIcon;
  badge?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Grouped settings card with a consistent icon, heading and badge slot. */
export function SettingsCard({
  title,
  description,
  icon: Icon,
  badge,
  children,
  className,
}: SettingsCardProps) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        'min-w-0 rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(13,43,29,0.04)] sm:p-6',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mint text-primary">
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3
              id={headingId}
              className="text-[15px] font-bold leading-tight tracking-tight text-ink"
            >
              {title}
            </h3>
            {description ? (
              <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
        </div>
        {badge ? <div className="shrink-0">{badge}</div> : null}
      </div>

      <div className="mt-4">{children}</div>
    </section>
  );
}
