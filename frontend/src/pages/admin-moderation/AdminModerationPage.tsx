import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  PawPrint,
  RefreshCw,
  Stethoscope,
  Store,
  X,
  type LucideIcon,
} from 'lucide-react';
import { dashboardApi } from '@/entities/dashboard';
import {
  fetchModerationLivestock,
  fetchModerationLivestockDetail,
  livestockQueryKeys,
  type LivestockModeration,
} from '@/entities/livestock';
import {
  fetchModerationPharmacies,
  fetchModerationPharmacy,
  pharmacyQueryKeys,
  type PharmacyModeration,
} from '@/entities/pharmacy';
import {
  fetchModerationVeterinarian,
  fetchModerationVeterinarians,
  veterinarianQueryKeys,
  type VeterinaryModerationProfile,
} from '@/entities/veterinarian';
import { LivestockModerationActions } from '@/features/livestock-moderation';
import { PharmacyModerationActions } from '@/features/pharmacy-moderation';
import { VeterinarianModerationActions } from '@/features/veterinarian-moderation';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { TableSkeleton } from '@/shared/ui/loading';

const PAGE_SIZE = 10;

type ModerationCategory = 'veterinary' | 'pharmacy' | 'livestock';
type ModerationTab = 'all' | ModerationCategory;
type ModerationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

const STATUS_LABELS: Record<ModerationStatus, string> = {
  PENDING: 'Kutilmoqda',
  APPROVED: 'Tasdiqlangan',
  REJECTED: 'Rad etilgan',
};

const CATEGORY_META: Record<
  ModerationCategory,
  { label: string; icon: LucideIcon; detailPath: string }
> = {
  veterinary: { label: 'Veterinariya', icon: Stethoscope, detailPath: 'Veterinar profili' },
  pharmacy: { label: 'Dorixona', icon: Store, detailPath: 'Dorixona filiali' },
  livestock: { label: 'Chorva', icon: PawPrint, detailPath: 'Chorva e’loni' },
};

const TABS: { key: ModerationTab; label: string }[] = [
  { key: 'all', label: 'Umumiy' },
  { key: 'veterinary', label: 'Veterinariya' },
  { key: 'pharmacy', label: 'Dorixona' },
  { key: 'livestock', label: 'Chorva' },
];

interface UnifiedItem {
  category: ModerationCategory;
  id: string;
  title: string;
  subtitle: string;
  status: ModerationStatus;
  createdAt: string;
  rejectionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  entity: VeterinaryModerationProfile | PharmacyModeration | LivestockModeration;
}

interface UnifiedPage {
  items: UnifiedItem[];
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

function toVeterinary(profile: VeterinaryModerationProfile): UnifiedItem {
  return {
    category: 'veterinary',
    id: profile.id,
    title: `${profile.firstName} ${profile.lastName}`.trim(),
    subtitle: [profile.professionalTitle, profile.specialization].filter(Boolean).join(' · '),
    status: profile.approvalStatus,
    createdAt: profile.createdAt,
    rejectionReason: profile.rejectionReason,
    reviewedBy: profile.reviewedBy,
    reviewedAt: profile.reviewedAt,
    entity: profile,
  };
}

function toPharmacy(branch: PharmacyModeration): UnifiedItem {
  return {
    category: 'pharmacy',
    id: branch.id,
    title: branch.name,
    subtitle: branch.address,
    status: branch.approvalStatus,
    createdAt: branch.createdAt,
    rejectionReason: branch.rejectionReason,
    reviewedBy: branch.reviewedBy,
    reviewedAt: branch.reviewedAt,
    entity: branch,
  };
}

function toLivestock(listing: LivestockModeration): UnifiedItem {
  return {
    category: 'livestock',
    id: listing.id,
    title: listing.title,
    subtitle: `${listing.quantity} dona · ${listing.listingStatus}`,
    status: listing.moderationStatus,
    createdAt: listing.createdAt,
    rejectionReason: listing.rejectionReason,
    reviewedBy: listing.reviewedBy,
    reviewedAt: listing.reviewedAt,
    entity: listing,
  };
}

async function fetchQueue(
  category: ModerationCategory,
  status: ModerationStatus | 'ALL',
  page: number,
): Promise<UnifiedPage> {
  if (category === 'veterinary') {
    const result = await fetchModerationVeterinarians(status, page, PAGE_SIZE);
    return {
      items: result.items.map(toVeterinary),
      totalElements: result.totalElements,
      totalPages: result.totalPages,
      hasNext: result.hasNext,
      hasPrevious: result.hasPrevious,
    };
  }
  if (category === 'pharmacy') {
    const result = await fetchModerationPharmacies(status, page, PAGE_SIZE);
    return {
      items: result.items.map(toPharmacy),
      totalElements: result.totalElements,
      totalPages: result.totalPages,
      hasNext: result.hasNext,
      hasPrevious: result.hasPrevious,
    };
  }
  const result = await fetchModerationLivestock(status, page, PAGE_SIZE);
  return {
    items: result.items.map(toLivestock),
    totalElements: result.totalElements,
    totalPages: result.totalPages,
    hasNext: result.hasNext,
    hasPrevious: result.hasPrevious,
  };
}

async function fetchItemDetail(category: ModerationCategory, id: string): Promise<UnifiedItem> {
  if (category === 'veterinary') return toVeterinary(await fetchModerationVeterinarian(id));
  if (category === 'pharmacy') return toPharmacy(await fetchModerationPharmacy(id));
  return toLivestock(await fetchModerationLivestockDetail(id));
}

/** `/admin/moderation` — unified queue for veterinary, pharmacy and livestock moderation. */
export function AdminModerationPage() {
  const [tab, setTab] = useState<ModerationTab>('all');
  const [status, setStatus] = useState<ModerationStatus | 'ALL'>('PENDING');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<UnifiedItem | null>(null);

  const category: ModerationCategory | null = tab === 'all' ? null : tab;
  const queueQuery = useQuery({
    queryKey: ['admin-moderation', category, status, page],
    queryFn: () => fetchQueue(category as ModerationCategory, status, page),
    enabled: category !== null,
    placeholderData: keepPreviousData,
  });

  const selectTab = (next: ModerationTab) => {
    setTab(next);
    setPage(0);
    setSelected(null);
  };

  return (
    <div className="w-full space-y-5">
      <header className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
          Moderatsiya
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Veterinariya profillari, dorixona filiallari va chorva e’lonlarini yagona
          navbatdan ko‘rib chiqing.
        </p>
      </header>

      <div
        role="tablist"
        aria-label="Moderatsiya turi"
        className="flex flex-wrap items-center gap-1.5"
      >
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => selectTab(item.key)}
            className={cn(
              'rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors',
              tab === item.key
                ? 'border-primary/20 bg-mint text-primary'
                : 'border-line bg-white text-muted-foreground hover:text-ink',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'all' ? (
        <ModerationOverview onOpen={selectTab} />
      ) : (
        <>
          <section
            aria-label="Filtrlar"
            className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-white p-4 sm:p-5"
          >
            <div className="w-full max-w-xs space-y-1.5">
              <Label htmlFor="moderation-status">Holat</Label>
              <select
                id="moderation-status"
                className={selectClassName}
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value as ModerationStatus | 'ALL');
                  setPage(0);
                }}
              >
                <option value="PENDING">Kutilmoqda</option>
                <option value="APPROVED">Tasdiqlangan</option>
                <option value="REJECTED">Rad etilgan</option>
                <option value="ALL">Barchasi</option>
              </select>
            </div>
            <p className="text-[11.5px] leading-relaxed text-muted-foreground">
              Qidiruv bu moderatsiya navbatlarida hozircha qo‘llab-quvvatlanmaydi.
            </p>
          </section>

          <section
            aria-labelledby="moderation-queue-heading"
            className="overflow-hidden rounded-2xl border border-line bg-white"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <h2
                  id="moderation-queue-heading"
                  className="text-[15px] font-bold tracking-tight text-ink"
                >
                  {CATEGORY_META[category as ModerationCategory].label} navbati
                </h2>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  {queueQuery.isLoading
                    ? 'Yuklanmoqda…'
                    : `${queueQuery.data?.totalElements ?? 0} ta yozuv`}
                </p>
              </div>
              {queueQuery.isFetching && !queueQuery.isLoading ? (
                <span className="text-[11.5px] font-medium text-muted-foreground">
                  Yangilanmoqda…
                </span>
              ) : null}
            </div>

            {queueQuery.isLoading ? (
              <div className="p-4 sm:p-5">
                <TableSkeleton rows={4} />
              </div>
            ) : queueQuery.isError ? (
              <div role="alert" className="px-6 py-12 text-center">
                <AlertTriangle className="mx-auto h-8 w-8 text-danger" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-ink">
                  Navbatni yuklab bo‘lmadi.
                </p>
                <Button variant="outline" className="mt-4" onClick={() => queueQuery.refetch()}>
                  <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" /> Qayta urinish
                </Button>
              </div>
            ) : (queueQuery.data?.items.length ?? 0) === 0 ? (
              <div className="px-6 py-14 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-subtle text-muted-foreground">
                  <ClipboardCheck className="h-6 w-6" aria-hidden="true" />
                </span>
                <p className="mt-3 text-sm font-semibold text-ink">
                  Bu holatda yozuv yo‘q.
                </p>
                <p className="mt-1 text-[12.5px] text-muted-foreground">
                  Boshqa holat filtrini tanlab ko‘ring.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {queueQuery.data!.items.map((item) => (
                  <li
                    key={`${item.category}-${item.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-line bg-subtle px-2 py-0.5 text-[10.5px] font-semibold text-muted-foreground">
                          {CATEGORY_META[item.category].label}
                        </span>
                        <StatusBadge status={item.status} />
                      </div>
                      <p className="mt-1 truncate text-[14px] font-semibold text-ink">
                        {item.title}
                      </p>
                      <p className="truncate text-[12px] text-muted-foreground">
                        {item.subtitle || '—'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <time
                        dateTime={item.createdAt}
                        className="hidden text-[11.5px] text-muted-foreground sm:block"
                      >
                        {formatDate(item.createdAt)}
                      </time>
                      <Button variant="outline" size="sm" onClick={() => setSelected(item)}>
                        Batafsil
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {(queueQuery.data?.totalPages ?? 0) > 1 ? (
              <nav
                aria-label="Sahifalash"
                className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5"
              >
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 0 || queueQuery.isFetching}
                  onClick={() => setPage((value) => Math.max(0, value - 1))}
                >
                  <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" /> Oldingi
                </Button>
                <p className="text-[12px] font-medium text-muted-foreground">
                  {page + 1} / {queueQuery.data?.totalPages ?? 1}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!queueQuery.data?.hasNext || queueQuery.isFetching}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Keyingi <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
                </Button>
              </nav>
            ) : null}
          </section>
        </>
      )}

      {selected ? (
        <ModerationDetailDrawer item={selected} onClose={() => setSelected(null)} />
      ) : null}
    </div>
  );
}

function ModerationOverview({ onOpen }: { onOpen: (tab: ModerationTab) => void }) {
  const dashboardQuery = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: dashboardApi.getDashboard,
  });

  const cards: { category: ModerationCategory; pending: number }[] = dashboardQuery.data
    ? [
        { category: 'veterinary', pending: dashboardQuery.data.veterinary.pending },
        { category: 'pharmacy', pending: dashboardQuery.data.pharmacy.pending },
        { category: 'livestock', pending: dashboardQuery.data.livestock.pendingModeration },
      ]
    : [];

  return (
    <section aria-label="Moderatsiya umumiy ko‘rinishi" className="space-y-3">
      {dashboardQuery.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-[104px] animate-pulse rounded-2xl border border-line bg-white" />
          ))}
        </div>
      ) : dashboardQuery.isError ? (
        <div role="alert" className="rounded-2xl border border-line bg-white px-6 py-10 text-center">
          <p className="text-sm font-semibold text-ink">Umumiy ma’lumotni yuklab bo‘lmadi.</p>
          <Button variant="outline" className="mt-3" onClick={() => dashboardQuery.refetch()}>
            Qayta urinish
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          {cards.map(({ category, pending }) => {
            const meta = CATEGORY_META[category];
            const Icon = meta.icon;
            return (
              <article key={category} className="rounded-2xl border border-line bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-medium text-muted-foreground">
                      {meta.label}
                    </p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-ink">{pending}</p>
                    <p className="text-[11.5px] text-muted-foreground">kutilayotgan yozuv</p>
                  </div>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3 w-full"
                  onClick={() => onOpen(category)}
                >
                  Navbatni ochish
                </Button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function ModerationDetailDrawer({
  item,
  onClose,
}: {
  item: UnifiedItem;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const detailQuery = useQuery({
    queryKey: ['admin-moderation', 'detail', item.category, item.id],
    queryFn: () => fetchItemDetail(item.category, item.id),
  });
  const current = detailQuery.data ?? item;

  const onReviewed = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin-moderation'] });
    await queryClient.invalidateQueries({ queryKey: veterinarianQueryKeys.all });
    await queryClient.invalidateQueries({ queryKey: pharmacyQueryKeys.all });
    await queryClient.invalidateQueries({ queryKey: livestockQueryKeys.all });
  };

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
        aria-labelledby="moderation-detail-title"
        className="relative z-50 h-full w-full max-w-lg overflow-y-auto border-l border-line bg-white p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {CATEGORY_META[current.category].detailPath}
            </p>
            <h2 id="moderation-detail-title" className="mt-0.5 truncate text-lg font-bold text-ink">
              {current.title}
            </h2>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Yopish">
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {detailQuery.isLoading ? (
          <div className="mt-4">
            <TableSkeleton rows={4} />
          </div>
        ) : detailQuery.isError ? (
          <div role="alert" className="mt-6 text-center">
            <p className="text-sm font-semibold text-ink">Ma’lumotni yuklab bo‘lmadi.</p>
            <Button variant="outline" className="mt-3" onClick={() => detailQuery.refetch()}>
              Qayta urinish
            </Button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={current.status} />
              <span className="rounded-full border border-line bg-subtle px-2 py-0.5 text-[10.5px] font-semibold text-muted-foreground">
                {CATEGORY_META[current.category].label}
              </span>
            </div>

            <DetailFields item={current} />

            {current.rejectionReason ? (
              <div className="rounded-xl border border-danger/20 bg-danger-soft p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-danger">
                  Rad etish sababi
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink">
                  {current.rejectionReason}
                </p>
              </div>
            ) : null}

            <dl className="grid gap-2 rounded-xl border border-line bg-subtle/40 p-3 text-sm">
              <Detail label="ID" value={current.id} mono />
              <Detail label="Yaratilgan" value={formatDateTime(current.createdAt)} />
              <Detail
                label="Ko‘rib chiqqan admin"
                value={current.reviewedBy ?? '—'}
                mono
              />
              <Detail
                label="Ko‘rib chiqilgan"
                value={current.reviewedAt ? formatDateTime(current.reviewedAt) : '—'}
              />
            </dl>

            {current.status === 'PENDING' || current.status === 'APPROVED' ? (
              <div className="border-t border-line pt-4">
                <ModerationActions item={current} onReviewed={onReviewed} />
              </div>
            ) : (
              <p className="rounded-xl border border-line bg-subtle/40 px-3 py-2.5 text-[12.5px] text-muted-foreground">
                Ko‘rib chiqilgan yozuvda moderatsiya amallari mavjud emas.
              </p>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}

function ModerationActions({ item, onReviewed }: { item: UnifiedItem; onReviewed: () => void }) {
  if (item.category === 'veterinary') {
    return (
      <VeterinarianModerationActions
        profileId={item.id}
        approvalStatus={item.status}
        onReviewed={onReviewed}
      />
    );
  }
  if (item.category === 'pharmacy') {
    return (
      <PharmacyModerationActions
        branchId={item.id}
        approvalStatus={item.status}
        onReviewed={onReviewed}
      />
    );
  }
  return (
    <LivestockModerationActions
      listingId={item.id}
      moderationStatus={item.status}
      onReviewed={onReviewed}
    />
  );
}

function DetailFields({ item }: { item: UnifiedItem }) {
  if (item.category === 'veterinary') {
    const profile = item.entity as VeterinaryModerationProfile;
    return (
      <dl className="grid gap-2 text-sm">
        <Detail label="Telefon" value={profile.phone} />
        <Detail label="Manzil" value={profile.address} />
        <Detail label="Tajriba" value={`${profile.experienceYears} yil`} />
        <Detail label="Ta’lim" value={profile.education ?? '—'} />
        <Detail label="Tavsif" value={profile.description ?? '—'} />
        <Detail label="Egasi ID" value={profile.providerUserId} mono />
      </dl>
    );
  }
  if (item.category === 'pharmacy') {
    const branch = item.entity as PharmacyModeration;
    return (
      <dl className="grid gap-2 text-sm">
        <Detail label="Telefon" value={branch.phone} />
        <Detail label="Manzil" value={branch.address} />
        <Detail label="Ish vaqti" value={branch.workingHours} />
        <Detail label="Tavsif" value={branch.description ?? '—'} />
        <Detail label="Egasi ID" value={branch.providerUserId} mono />
      </dl>
    );
  }
  const listing = item.entity as LivestockModeration;
  return (
    <dl className="grid gap-2 text-sm">
      <Detail label="Chorva turi" value={listing.livestockType} />
      <Detail label="Zoti" value={listing.breed ?? '—'} />
      <Detail label="Narx" value={`${listing.price} ${listing.currency}`} />
      <Detail label="Soni" value={String(listing.quantity)} />
      <Detail label="E’lon holati" value={listing.listingStatus} />
      <Detail label="Telefon" value={listing.contactPhone} />
      <Detail label="Manzil" value={listing.address ?? '—'} />
      <Detail label="Tavsif" value={listing.description} />
      <Detail label="Egasi ID" value={listing.ownerUserId} mono />
    </dl>
  );
}

function StatusBadge({ status }: { status: ModerationStatus }) {
  const styles: Record<ModerationStatus, string> = {
    PENDING: 'border-warning/25 bg-warning-soft text-warning',
    APPROVED: 'border-primary/20 bg-mint text-primary',
    REJECTED: 'border-danger/20 bg-danger-soft text-danger',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold',
        styles[status],
      )}
    >
      {STATUS_LABELS[status]}
    </span>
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

function formatDate(value: string): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('uz-UZ', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

function formatDateTime(value: string): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('uz-UZ', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

const selectClassName =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';
