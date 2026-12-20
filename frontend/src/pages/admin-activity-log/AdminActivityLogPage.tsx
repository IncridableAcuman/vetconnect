import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  History,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  ACTIVITY_ACTION_LABELS,
  ACTIVITY_TARGET_TYPE_LABELS,
  actorName,
  activityLogQueryKeys,
  DEFAULT_ACTIVITY_LOG_SORT,
  fetchActivityLog,
  METADATA_LABELS,
  type ActivityAction,
  type ActivityLogEntry,
  type ActivityLogFilters,
  type ActivityLogSort,
  type ActivityTargetType,
} from '@/entities/activity-log';
import { ApiClientError } from '@/shared/api/apiClient';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { TableSkeleton } from '@/shared/ui/loading';

const PAGE_SIZE = 20;
const dateTimeFormatter = new Intl.DateTimeFormat('uz-UZ', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const ACTION_OPTIONS: ActivityAction[] = [
  'APPROVE',
  'REJECT',
  'BLOCK_USER',
  'UNBLOCK_USER',
  'ACTIVATE',
  'DEACTIVATE',
  'SOFT_DELETE',
  'RESTORE',
];
const TARGET_OPTIONS: ActivityTargetType[] = [
  'USER',
  'PROVIDER_APPLICATION',
  'VETERINARIAN_PROFILE',
  'PHARMACY_PROFILE',
  'LIVESTOCK_LISTING',
];
const SORT_OPTIONS: { value: ActivityLogSort; label: string }[] = [
  { value: DEFAULT_ACTIVITY_LOG_SORT, label: 'Eng yangi' },
  { value: 'createdAt,asc', label: 'Eng eski' },
  { value: 'action,asc', label: 'Amal bo‘yicha' },
  { value: 'targetType,asc', label: 'Target turi bo‘yicha' },
];

const EMPTY_FILTERS: ActivityLogFilters = {};

/** `/admin/activity-log` — read-only view over the append-only audit trail. */
export function AdminActivityLogPage() {
  const [draft, setDraft] = useState<ActivityLogFilters>(EMPTY_FILTERS);
  const [filters, setFilters] = useState<ActivityLogFilters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<ActivityLogSort>(DEFAULT_ACTIVITY_LOG_SORT);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<ActivityLogEntry | null>(null);

  const query = useQuery({
    queryKey: activityLogQueryKeys.list(filters, page, PAGE_SIZE, sort),
    queryFn: () => fetchActivityLog(filters, page, PAGE_SIZE, sort),
    placeholderData: keepPreviousData,
  });

  const items = query.data?.items ?? [];
  const total = query.data?.totalElements ?? 0;
  const totalPages = query.data?.totalPages ?? 0;

  const applyFilters = (event: React.FormEvent) => {
    event.preventDefault();
    setFilters({ ...draft });
    setPage(0);
  };

  const resetFilters = () => {
    setDraft(EMPTY_FILTERS);
    setFilters(EMPTY_FILTERS);
    setSort(DEFAULT_ACTIVITY_LOG_SORT);
    setPage(0);
  };

  return (
    <div className="w-full space-y-5">
      <header className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
          Faoliyat jurnali
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Administratorlar tomonidan bajarilgan amallar tarixi. Yozuvlar faqat
          o‘qish uchun mo‘ljallangan va o‘zgartirilmaydi.
        </p>
      </header>

      <form
        aria-label="Faoliyat filtrlari"
        onSubmit={applyFilters}
        className="rounded-2xl border border-line bg-white p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="activity-actor">Aktor ID</Label>
            <Input
              id="activity-actor"
              value={draft.actorId ?? ''}
              onChange={(event) => setDraft((value) => ({ ...value, actorId: event.target.value }))}
              placeholder="UUID"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="activity-action">Amal</Label>
            <select
              id="activity-action"
              className={selectClassName}
              value={draft.action ?? 'ALL'}
              onChange={(event) =>
                setDraft((value) => ({
                  ...value,
                  action: event.target.value as ActivityAction | 'ALL',
                }))
              }
            >
              <option value="ALL">Barcha amallar</option>
              {ACTION_OPTIONS.map((action) => (
                <option key={action} value={action}>
                  {ACTIVITY_ACTION_LABELS[action]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="activity-target-type">Target turi</Label>
            <select
              id="activity-target-type"
              className={selectClassName}
              value={draft.targetType ?? 'ALL'}
              onChange={(event) =>
                setDraft((value) => ({
                  ...value,
                  targetType: event.target.value as ActivityTargetType | 'ALL',
                }))
              }
            >
              <option value="ALL">Barcha turlar</option>
              {TARGET_OPTIONS.map((target) => (
                <option key={target} value={target}>
                  {ACTIVITY_TARGET_TYPE_LABELS[target]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="activity-target-id">Target ID</Label>
            <Input
              id="activity-target-id"
              value={draft.targetId ?? ''}
              onChange={(event) => setDraft((value) => ({ ...value, targetId: event.target.value }))}
              placeholder="UUID"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="activity-from">Boshlanish sanasi</Label>
            <Input
              id="activity-from"
              type="date"
              value={draft.from ?? ''}
              onChange={(event) => setDraft((value) => ({ ...value, from: event.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="activity-to">Tugash sanasi</Label>
            <Input
              id="activity-to"
              type="date"
              value={draft.to ?? ''}
              onChange={(event) => setDraft((value) => ({ ...value, to: event.target.value }))}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button type="submit">
            <Search className="mr-1 h-4 w-4" aria-hidden="true" /> Filtrlash
          </Button>
          <Button type="button" variant="outline" onClick={resetFilters}>
            <X className="mr-1 h-4 w-4" aria-hidden="true" /> Tozalash
          </Button>
          <div className="ml-auto flex items-center gap-2">
            <Label htmlFor="activity-sort" className="text-[12px] text-muted-foreground">
              Tartiblash
            </Label>
            <select
              id="activity-sort"
              className={cn(selectClassName, 'h-9 w-auto')}
              value={sort}
              onChange={(event) => {
                setSort(event.target.value as ActivityLogSort);
                setPage(0);
              }}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </form>

      <section
        aria-labelledby="activity-log-heading"
        className="overflow-hidden rounded-2xl border border-line bg-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h2 id="activity-log-heading" className="text-[15px] font-bold tracking-tight text-ink">
              Yozuvlar
            </h2>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              {query.isLoading ? 'Yuklanmoqda…' : `Jami ${total} ta yozuv`}
            </p>
          </div>
          {query.isFetching && !query.isLoading ? (
            <span className="text-[11.5px] font-medium text-muted-foreground">Yangilanmoqda…</span>
          ) : null}
        </div>

        {query.isLoading ? (
          <div className="p-4 sm:p-5">
            <TableSkeleton rows={6} />
          </div>
        ) : query.isError ? (
          <div role="alert" className="px-6 py-12 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-danger" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-ink">
              {describeListError(query.error)}
            </p>
            <Button variant="outline" className="mt-4" onClick={() => query.refetch()}>
              <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" /> Qayta urinish
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-subtle text-muted-foreground">
              <History className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink">Yozuv topilmadi.</p>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              Filtrlarni o‘zgartirib qayta urinib ko‘ring.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-subtle/50 text-[11.5px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Vaqt</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Aktor</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Amal</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Target</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-semibold">Batafsil</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((entry) => (
                  <tr key={entry.id} className="align-top hover:bg-subtle/30">
                    <td className="whitespace-nowrap px-4 py-3 text-[12.5px] text-muted-foreground">
                      <time dateTime={entry.occurredAt}>
                        {dateTimeFormatter.format(new Date(entry.occurredAt))}
                      </time>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{actorName(entry.actor)}</p>
                      <p className="mt-0.5 break-all font-mono text-[11px] text-muted-foreground">
                        {entry.actorId}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full border border-primary/20 bg-mint px-2.5 py-1 text-[11px] font-semibold text-primary">
                        {ACTIVITY_ACTION_LABELS[entry.action] ?? entry.action}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[12.5px] font-medium text-ink">
                        {ACTIVITY_TARGET_TYPE_LABELS[entry.targetType] ?? entry.targetType}
                      </p>
                      <p className="mt-0.5 break-all font-mono text-[11px] text-muted-foreground">
                        {entry.targetId}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="outline" size="sm" onClick={() => setSelected(entry)}>
                        Ko‘rish
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 ? (
          <nav
            aria-label="Sahifalash"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5"
          >
            <Button
              variant="outline"
              size="sm"
              disabled={page === 0 || query.isFetching}
              onClick={() => setPage((value) => Math.max(0, value - 1))}
            >
              <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" /> Oldingi
            </Button>
            <p className="text-[12px] font-medium text-muted-foreground">
              {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} / {total} ·{' '}
              {page + 1}-sahifa
            </p>
            <Button
              variant="outline"
              size="sm"
              disabled={!query.data?.hasNext || query.isFetching}
              onClick={() => setPage((value) => value + 1)}
            >
              Keyingi <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
            </Button>
          </nav>
        ) : null}
      </section>

      {selected ? (
        <ActivityDetailDrawer entry={selected} onClose={() => setSelected(null)} />
      ) : null}
    </div>
  );
}

function ActivityDetailDrawer({
  entry,
  onClose,
}: {
  entry: ActivityLogEntry;
  onClose: () => void;
}) {
  const metadata = Object.entries(entry.metadata ?? {});

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button
        type="button"
        aria-label="Yopish"
        className="absolute inset-0 bg-ink/30"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-detail-title"
        className="relative z-50 h-full w-full max-w-lg overflow-y-auto border-l border-line bg-white p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="activity-detail-title" className="text-lg font-bold text-ink">
            Yozuv tafsiloti
          </h2>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Yopish">
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <dl className="mt-4 grid gap-3 text-sm">
          <Detail label="Event ID" value={entry.id} mono />
          <Detail
            label="Aktor"
            value={`${actorName(entry.actor)} · ${entry.actorId}`}
            mono={false}
          />
          <Detail
            label="Amal"
            value={ACTIVITY_ACTION_LABELS[entry.action] ?? entry.action}
          />
          <Detail
            label="Target turi"
            value={ACTIVITY_TARGET_TYPE_LABELS[entry.targetType] ?? entry.targetType}
          />
          <Detail label="Target ID" value={entry.targetId} mono />
          <Detail
            label="Vaqt"
            value={dateTimeFormatter.format(new Date(entry.occurredAt))}
          />
        </dl>

        <section aria-labelledby="activity-metadata-heading" className="mt-5">
          <h3
            id="activity-metadata-heading"
            className="text-[11.5px] font-bold uppercase tracking-wide text-muted-foreground"
          >
            Qo‘shimcha ma’lumot
          </h3>
          {metadata.length === 0 ? (
            <p className="mt-2 text-[13px] text-muted-foreground">
              Qo‘shimcha ma’lumot yo‘q.
            </p>
          ) : (
            <dl className="mt-2 divide-y divide-line rounded-xl border border-line">
              {metadata.map(([key, value]) => (
                <div key={key} className="grid grid-cols-[140px_1fr] gap-3 px-3 py-2">
                  <dt className="text-[12px] font-medium text-muted-foreground">
                    {METADATA_LABELS[key] ?? key}
                  </dt>
                  <dd className="break-words text-[13px] text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </aside>
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[130px_1fr] gap-3">
      <dt className="text-[12px] font-medium text-muted-foreground">{label}</dt>
      <dd
        className={
          mono ? 'break-all font-mono text-[11.5px] text-ink' : 'break-words text-[13px] text-ink'
        }
      >
        {value}
      </dd>
    </div>
  );
}

function describeListError(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.status === 401) return 'Avtorizatsiya talab qilinadi. Qayta kiring.';
    if (error.status === 403) return 'Bu sahifaga kirish uchun ADMIN ruxsati kerak.';
    if (error.status === 400) return "So'rov noto'g'ri. Filtrlarni tekshiring.";
  }
  return 'Faoliyat jurnalini yuklab bo‘lmadi.';
}

const selectClassName =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';
