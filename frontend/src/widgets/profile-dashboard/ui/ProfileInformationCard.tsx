import { useId, type ReactNode } from 'react';
import type { DashboardIcon } from '@/widgets/dashboard/model/navigation';
import { cn } from '@/shared/lib/cn';

interface ProfileInformationRowProps {
  label: string;
  value: ReactNode;
  icon?: DashboardIcon;
  hint?: string;
  className?: string;
}

/** A single label/value row inside a profile information card. */
export function ProfileInformationRow({
  label,
  value,
  icon: Icon,
  hint,
  className,
}: ProfileInformationRowProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-1 border-b border-line py-3 last:border-0 last:pb-0 first:pt-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6',
        className,
      )}
    >
      <dt className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
        {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
        {label}
      </dt>
      <dd className="min-w-0 text-sm font-semibold text-ink sm:text-right">
        <span className="break-words">{value}</span>
        {hint ? (
          <span className="mt-1 block text-[11.5px] font-normal leading-snug text-muted-foreground">
            {hint}
          </span>
        ) : null}
      </dd>
    </div>
  );
}

interface ProfileInformationCardProps {
  title: string;
  description?: string;
  icon: DashboardIcon;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Grouped profile data card with a consistent header and row list. */
export function ProfileInformationCard({
  title,
  description,
  icon: Icon,
  action,
  children,
  className,
}: ProfileInformationCardProps) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        'rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(13,43,29,0.04)] sm:p-6',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mint text-primary">
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              id={headingId}
              className="text-[15px] font-bold leading-tight tracking-tight text-ink"
            >
              {title}
            </h2>
            {description ? (
              <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
        </div>
        {action}
      </div>

      <dl className="mt-4">{children}</dl>
    </section>
  );
}

/** Muted placeholder used for optional values the API left empty. */
export function EmptyProfileValue({ children = 'Kiritilmagan' }: { children?: ReactNode }) {
  return <span className="font-normal text-muted-foreground">{children}</span>;
}
