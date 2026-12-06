import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Layers,
  Plus,
  Power,
  X,
  XCircle,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  deleteLivestock,
  fetchMyLivestock,
  fetchMyLivestockStats,
  livestockQueryKeys,
  resubmitLivestock,
  updateLivestockStatus,
  type LivestockListingStatus,
  type LivestockOwner,
} from '@/entities/livestock';
import { LivestockOwnerCard } from '@/features/manage-livestock';
import { ApiClientError } from '@/shared/api/apiClient';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';

type OwnerFilter = 'all' | 'pending' | 'approved' | 'rejected' | 'active' | 'inactive' | 'sold';

const FILTERS: { key: OwnerFilter; label: string; match: (listing: LivestockOwner) => boolean }[] = [
  { key: 'all', label: 'Barchasi', match: () => true },
  { key: 'pending', label: 'Moderatsiyada', match: (l) => l.moderationStatus === 'PENDING' },
  { key: 'approved', label: 'Tasdiqlangan', match: (l) => l.moderationStatus === 'APPROVED' },
  { key: 'rejected', label: 'Rad etilgan', match: (l) => l.moderationStatus === 'REJECTED' },
  { key: 'active', label: 'Faol', match: (l) => l.listingStatus === 'ACTIVE' },
  { key: 'inactive', label: 'Nofaol', match: (l) => l.listingStatus === 'INACTIVE' },
  { key: 'sold', label: 'Sotilgan', match: (l) => l.listingStatus === 'SOLD' },
];

const PAGE_SIZE = 10;
/** The list endpoint has no status filter, so filtered tabs load the max page. */
const FILTER_PAGE_SIZE = 50;

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    if (error.status === 404) return 'E’lon topilmadi yoki o‘chirilgan.';
    if (error.status === 409) return 'E’lon holati bilan ziddiyat yuz berdi. Qayta yuklab ko‘ring.';
    return error.message;
  }
  return fallback;
}

export function MyLivestockPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState<OwnerFilter>('all');
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<LivestockOwner | null>(null);

  const filtered = filter !== 'all';
  const queryPage = filtered ? 0 : page;
  const querySize = filtered ? FILTER_PAGE_SIZE : PAGE_SIZE;

  const listingsQuery = useQuery({
    queryKey: [...livestockQueryKeys.myListings, queryPage, querySize],
    queryFn: () => fetchMyLivestock(queryPage, querySize),
  });
  const statsQuery = useQuery({
    queryKey: [...livestockQueryKeys.myListings, 'stats'],
    queryFn: fetchMyLivestockStats,
  });

  const listings = listingsQuery.data?.items ?? [];
  const activeFilter = FILTERS.find((item) => item.key === filter) ?? FILTERS[0]!;
  const visible = listings.filter(activeFilter.match);
  const stats = statsQuery.data;

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: livestockQueryKeys.all });
  };

  const resubmit = useMutation({
    mutationFn: (listing: LivestockOwner) => resubmitLivestock(listing.id),
    onSuccess: async (listing) => {
      setActionError(null);
      setNotice(`“${listing.title}” qayta moderatsiyaga yuborildi.`);
      await invalidate();
    },
    onError: (error) => setActionError(errorMessage(error, 'E’lonni qayta yuborishda xatolik.')),
  });

  const setStatus = useMutation({
    mutationFn: ({ listing, status }: { listing: LivestockOwner; status: LivestockListingStatus }) =>
      updateLivestockStatus(listing.id, status),
    onSuccess: async (listing) => {
      setActionError(null);
      setNotice(`“${listing.title}” holati yangilandi.`);
      await invalidate();
    },
    onError: (error) => setActionError(errorMessage(error, 'Holatni o‘zgartirishda xatolik.')),
  });

  const remove = useMutation({
    mutationFn: (listing: LivestockOwner) => deleteLivestock(listing.id),
    onSuccess: async (_data, listing) => {
      setActionError(null);
      setToDelete(null);
      setNotice(`“${listing.title}” o‘chirildi va ommaga ko‘rinmaydi.`);
      if (listings.length === 1 && page > 0) setPage((value) => value - 1);
      await invalidate();
    },
    onError: (error) => setActionError(errorMessage(error, 'E’lonni o‘chirishda xatolik.')),
  });

  const busy = resubmit.isPending || setStatus.isPending || remove.isPending;
  const total = listingsQuery.data?.totalElements ?? 0;
  const totalPages = listingsQuery.data?.totalPages ?? 0;

  return (
    <div className="w-full space-y-5">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
        <Link to="/profile" className="transition-colors hover:text-primary">Bosh panel</Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="font-semibold text-ink">Mening e’lonlarim</span>
      </nav>

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">Mening e’lonlarim</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Chorva e’lonlaringizni boshqaring va ularning holatini kuzatib boring.
          </p>
        </div>
        <Button onClick={() => navigate('/profile/listings/new')} className="h-10 rounded-xl">
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Yangi e’lon
        </Button>
      </header>

      {notice ? (
        <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-success/20 bg-success-soft px-4 py-3 text-sm font-medium text-ink">
          <span className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            {notice}
          </span>
          <button type="button" aria-label="Yopish" onClick={() => setNotice(null)} className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-white/60 hover:text-ink">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {actionError ? (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
          {actionError}
          <button type="button" aria-label="Yopish" onClick={() => setActionError(null)} className="rounded-md p-1 hover:bg-white/60">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <section aria-label="Statistika" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Layers} label="Jami e’lonlar" value={stats?.total} loading={statsQuery.isLoading} />
        <StatCard icon={Power} label="Faol" value={stats?.active} loading={statsQuery.isLoading} />
        <StatCard icon={Clock3} label="Moderatsiyada" value={stats?.pending} loading={statsQuery.isLoading} />
        <StatCard icon={XCircle} label="Rad etilganlar" value={stats?.rejected} loading={statsQuery.isLoading} />
      </section>

      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="E’lonlarni filtrlash">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={filter === item.key}
            onClick={() => { setFilter(item.key); setPage(0); }}
            className={cn(
              'rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors',
              filter === item.key
                ? 'border-primary/20 bg-mint text-primary'
                : 'border-line bg-white text-muted-foreground hover:text-ink',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filtered && listings.length > 0 && (listingsQuery.data?.hasNext ?? false) ? (
        <p className="text-[11.5px] text-muted-foreground">
          Filtr eng so‘nggi {FILTER_PAGE_SIZE} ta e’lon ichida qo‘llanadi. Aniqroq natija uchun “Barchasi”dan foydalaning.
        </p>
      ) : null}

      {listingsQuery.isLoading ? (
        <p role="status" className="py-12 text-center text-muted-foreground">Yuklanmoqda…</p>
      ) : listingsQuery.isError ? (
        <div role="alert" className="py-12 text-center">
          <p className="text-destructive">Yuklashda xatolik.</p>
          <Button variant="outline" className="mt-4" onClick={() => listingsQuery.refetch()}>Qayta urinish</Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center">
          <p className="text-sm font-semibold text-ink">
            {listings.length === 0 ? 'Hozircha e’lonlar yo‘q.' : 'Bu filtr bo‘yicha e’lonlar topilmadi.'}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {listings.length === 0
              ? 'Birinchi chorva e’loningizni yaratish uchun “Yangi e’lon” tugmasini bosing.'
              : 'Boshqa filtrni tanlang yoki yangi e’lon yarating.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {visible.map((listing) => (
            <LivestockOwnerCard
              key={listing.id}
              listing={listing}
              busy={busy}
              onView={() => navigate(`/profile/listings/${listing.id}`)}
              onEdit={() => navigate(`/profile/listings/${listing.id}/edit`)}
              onResubmit={() => resubmit.mutate(listing)}
              onStatus={(status) => setStatus.mutate({ listing, status })}
              onDelete={() => setToDelete(listing)}
            />
          ))}
        </div>
      )}

      {!filtered && totalPages > 1 ? (
        <nav aria-label="Sahifalar" className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-2.5">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>
            <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" /> Oldingi
          </Button>
          <p className="text-[12px] font-medium text-muted-foreground">
            {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} / {total} · {page + 1}-sahifa
          </p>
          <Button variant="outline" size="sm" disabled={page + 1 >= totalPages} onClick={() => setPage((value) => value + 1)}>
            Keyingi <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </Button>
        </nav>
      ) : null}

      <ConfirmDialog
        open={toDelete !== null}
        title="Ushbu e’lonni o‘chirishni xohlaysizmi?"
        description={`“${toDelete?.title ?? ''}” o‘chiriladi va ommaga ko‘rinmaydi. Bu amalni bekor qilishning ommaviy yo‘li yo‘q.`}
        confirmLabel="O‘chirish"
        destructive
        pending={remove.isPending}
        onConfirm={() => { if (toDelete) remove.mutate(toDelete); }}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  loading,
}: {
  icon: typeof Layers;
  label: string;
  value?: number;
  loading: boolean;
}) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(13,43,29,0.04)]">
      <div className="flex items-center gap-2 text-[11.5px] font-semibold text-muted-foreground">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-mint text-primary">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="min-w-0">{label}</span>
      </div>
      <p className="mt-2 text-2xl font-extrabold tabular-nums text-ink">
        {loading ? <span className="inline-block h-6 w-10 animate-pulse rounded bg-subtle" aria-label="Yuklanmoqda" /> : (value ?? 0)}
      </p>
    </div>
  );
}
