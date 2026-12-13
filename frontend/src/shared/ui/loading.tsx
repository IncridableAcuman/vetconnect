import { useIsFetching } from '@tanstack/react-query';
import { cn } from '@/shared/lib/cn';
import { BrandMark } from '@/shared/ui/brand-mark';

/**
 * Ultra-thin top progress indicator shown whenever background TanStack Query
 * requests are active. Purely visual (`aria-hidden`) so it never interferes
 * with page-level `role="status"` announcements.
 */
export function TopLoadingBar() {
  const fetchingCount = useIsFetching();
  if (fetchingCount === 0) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-primary/10"
    >
      <div className="h-full w-2/5 origin-left animate-progress-slide rounded-full bg-gradient-to-r from-primary/60 via-primary to-primary/60" />
    </div>
  );
}

/**
 * Calm, centered full-page loader with a softly pulsing VetConnect mark and
 * rotating thin ring. Preserves `role="status"` and `Yuklanmoqda…` text.
 */
export function PageLoader({ label = 'Yuklanmoqda…' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[220px] flex-col items-center justify-center gap-3 px-4 py-12 text-center animate-fade-in"
    >
      <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-mint text-primary shadow-sm">
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-2xl border-2 border-primary/15 border-t-primary animate-spin"
          style={{ animationDuration: '1.1s' }}
        />
        <BrandMark className="h-6 w-6 animate-pulse-soft" />
      </div>
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
    </div>
  );
}

export function InlineLoader({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent',
        className,
      )}
      aria-label="Yuklanmoqda"
    />
  );
}

export function ButtonLoading({ label = 'Saqlanmoqda...' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <InlineLoader />
      {label}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'vc-shimmer animate-pulse rounded-lg bg-[#edf3ef]',
        className,
      )}
    />
  );
}

export function StatCardSkeleton() {
  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-3 h-7 w-16" />
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" role="status" aria-live="polite">
      <span className="sr-only">Yuklanmoqda…</span>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-11 w-full rounded-xl" />
      ))}
    </div>
  );
}

export function CardGridSkeleton({
  count = 6,
  withImage = false,
  columnsClassName = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3',
}: {
  count?: number;
  withImage?: boolean;
  columnsClassName?: string;
}) {
  return (
    <div role="status" aria-live="polite" className={columnsClassName}>
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          style={{ animationDelay: `${Math.min(index * 55, 220)}ms` }}
          className="animate-stagger-in overflow-hidden rounded-2xl border border-line bg-white p-5 shadow-sm"
        >
          {withImage ? <Skeleton className="mb-4 h-36 w-full rounded-xl" /> : null}
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="mt-2.5 h-3.5 w-1/2" />
          <Skeleton className="mt-4 h-3.5 w-5/6" />
          <Skeleton className="mt-2 h-3.5 w-3/4" />
          <Skeleton className="mt-5 h-4 w-20 rounded-full" />
        </div>
      ))}
      <span className="sr-only">Yuklanmoqda…</span>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-4 animate-fade-in">
      <Skeleton className="h-8 w-48" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
      <TableSkeleton />
    </div>
  );
}

export function DetailPageSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="container mx-auto max-w-3xl px-4 py-8 animate-fade-in"
    >
      <span className="sr-only">Yuklanmoqda…</span>
      <Skeleton className="mb-4 h-8 w-36 rounded-full" />
      <div className="space-y-5 rounded-2xl border border-line bg-white p-6 shadow-sm">
        <div className="space-y-2">
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-10 w-32 rounded-md" />
      </div>
    </div>
  );
}

export function ImageSkeleton({ className }: { className?: string }) {
  return <Skeleton className={cn('aspect-square w-full', className)} />;
}
