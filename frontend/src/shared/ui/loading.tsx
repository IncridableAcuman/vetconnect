import { cn } from '@/shared/lib/cn';

export function PageLoader() {
  return <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">Yuklanmoqda...</div>;
}

export function InlineLoader() {
  return <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-label="Yuklanmoqda" />;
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
  return <div className={cn('animate-pulse rounded-lg bg-subtle', className)} />;
}

export function StatCardSkeleton() {
  return <div className="rounded-2xl border border-line bg-white p-4"><Skeleton className="h-4 w-24" /><Skeleton className="mt-3 h-7 w-16" /></div>;
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2" role="status" aria-live="polite">
      <span className="sr-only">Yuklanmoqda…</span>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-48" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCardSkeleton /><StatCardSkeleton /><StatCardSkeleton />
      </div>
      <TableSkeleton />
    </div>
  );
}

export function DetailPageSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

export function ImageSkeleton({ className }: { className?: string }) {
  return <Skeleton className={cn('aspect-square w-full', className)} />;
}
