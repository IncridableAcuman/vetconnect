import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ImageIcon,
  Layers,
  PawPrint,
  Phone,
  UserRound,
} from 'lucide-react';
import {
  fetchModerationLivestock,
  fetchModerationLivestockDetail,
  LivestockPhotoImage,
  LivestockStatusBadges,
  livestockQueryKeys,
  LIVESTOCK_GENDER_LABELS,
  LIVESTOCK_TYPE_LABELS,
  type LivestockApprovalStatus,
  type LivestockModeration,
} from '@/entities/livestock';
import { LocationLabel } from '@/entities/location';
import { LivestockModerationActions } from '@/features/livestock-moderation';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { TableSkeleton } from '@/shared/ui/loading';

const PAGE_SIZE = 10;
const priceFormatter = new Intl.NumberFormat('uz-UZ');
const dateFormatter = new Intl.DateTimeFormat('uz-UZ', { day: 'numeric', month: 'short', year: 'numeric' });

type StatusFilter = LivestockApprovalStatus | 'ALL';

const FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'PENDING', label: 'Kutilmoqda' },
  { key: 'APPROVED', label: 'Tasdiqlangan' },
  { key: 'REJECTED', label: 'Rad etilgan' },
  { key: 'ALL', label: 'Barchasi' },
];

/** ADMIN-only livestock moderation queue + review detail. */
export function AdminLivestockPage() {
  const [status, setStatus] = useState<StatusFilter>('PENDING');
  const [page, setPage] = useState(0);
  const [showDeleted, setShowDeleted] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: livestockQueryKeys.moderation(status, page, PAGE_SIZE, showDeleted ? true : undefined),
    queryFn: () => fetchModerationLivestock(status, page, PAGE_SIZE, showDeleted ? true : undefined),
  });

  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.totalElements ?? 0;
  const totalPages = listQuery.data?.totalPages ?? 0;

  return (
    <div className="w-full space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
            Chorva e’lonlarini moderatsiya qilish
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            E’lonlarni ko‘rib chiqing, tasdiqlang yoki sabab bilan rad eting.
          </p>
        </div>
        {!listQuery.isLoading && !listQuery.isError ? (
          <p className="rounded-full border border-line bg-white px-3 py-1.5 text-[11.5px] font-semibold text-muted-foreground">
            Jami: <span className="tabular-nums text-ink">{total}</span> ta
          </p>
        ) : null}
      </header>

      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Moderatsiya holati">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={status === item.key}
            onClick={() => { setStatus(item.key); setPage(0); setExpandedId(null); }}
            className={cn(
              'rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors',
              status === item.key
                ? 'border-primary/20 bg-mint text-primary'
                : 'border-line bg-white text-muted-foreground hover:text-ink',
            )}
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={showDeleted}
          onClick={() => { setShowDeleted((value) => !value); setPage(0); setExpandedId(null); }}
          className={cn(
            'rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors',
            showDeleted
              ? 'border-danger/20 bg-danger-soft text-danger'
              : 'border-line bg-white text-muted-foreground hover:text-ink',
          )}
        >
          O‘chirilganlar
        </button>
      </div>

      {listQuery.isLoading ? (
        <TableSkeleton rows={4} />
      ) : listQuery.isError ? (
        <div role="alert" className="py-12 text-center">
          <p className="text-destructive">Navbatni yuklashda xatolik.</p>
          <Button variant="outline" className="mt-4" onClick={() => listQuery.refetch()}>Qayta urinish</Button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center">
          <p className="text-sm font-semibold text-ink">Ko‘rib chiqiladigan e’lonlar yo‘q.</p>
          <p className="mt-1 text-xs text-muted-foreground">Boshqa holat filtrini tanlab ko‘ring.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {items.map((listing) => (
            <ModerationCard
              key={listing.id}
              listing={listing}
              expanded={expandedId === listing.id}
              onToggle={() => setExpandedId((id) => (id === listing.id ? null : listing.id))}
            />
          ))}
        </div>
      )}

      {totalPages > 1 ? (
        <nav aria-label="Sahifalash" className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-2.5">
          <Button variant="outline" size="sm" disabled={!listQuery.data?.hasPrevious} onClick={() => setPage((value) => Math.max(0, value - 1))}>
            <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" /> Oldingi
          </Button>
          <p className="text-[12px] font-medium text-muted-foreground">
            {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} / {total} · {page + 1}-sahifa
          </p>
          <Button variant="outline" size="sm" disabled={!listQuery.data?.hasNext} onClick={() => setPage((value) => value + 1)}>
            Keyingi <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </Button>
        </nav>
      ) : null}
    </div>
  );
}

function ModerationCard({
  listing,
  expanded,
  onToggle,
}: {
  listing: LivestockModeration;
  expanded: boolean;
  onToggle: () => void;
}) {
  const detailQuery = useQuery({
    queryKey: livestockQueryKeys.moderationDetail(listing.id),
    queryFn: () => fetchModerationLivestockDetail(listing.id),
    enabled: expanded && !listing.deletedAt,
  });
  const data = listing.deletedAt ? listing : (detailQuery.data ?? listing);
  const primary = listing.photos.find((photo) => photo.primary) ?? listing.photos[0];

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(13,43,29,0.04)]">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:p-5">
        <div className="h-24 w-full shrink-0 overflow-hidden rounded-xl bg-subtle sm:h-[104px] sm:w-36">
          {primary ? (
            <LivestockPhotoImage url={primary.url} authenticated className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-primary/35">
              <PawPrint className="h-8 w-8" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-bold text-ink">{listing.title}</h2>
              <p className="mt-0.5 text-[12px] text-muted-foreground">
                {LIVESTOCK_TYPE_LABELS[listing.livestockType]}
                {listing.breed ? ` · ${listing.breed}` : ''} · {listing.quantity} dona
              </p>
            </div>
            <LivestockStatusBadges moderationStatus={listing.moderationStatus} listingStatus={listing.listingStatus} />
          </div>

          <p className="text-lg font-extrabold text-primary">{priceFormatter.format(listing.price)} UZS</p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <LocationLabel regionId={listing.regionId} districtId={listing.districtId} address={listing.address} />
            <span className="flex items-center gap-1 text-[12px] text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              {dateFormatter.format(new Date(listing.createdAt))}
            </span>
          </div>

          {listing.moderationStatus === 'REJECTED' && listing.rejectionReason ? (
            <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-[12px] font-medium text-danger">
              Rad etish sababi: {listing.rejectionReason}
            </p>
          ) : null}

          <Button variant="outline" size="sm" onClick={onToggle} aria-expanded={expanded}>
            {expanded ? (
              <>Batafsilni yopish <ChevronUp className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" /></>
            ) : (
              <>Batafsil <ChevronDown className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" /></>
            )}
          </Button>
        </div>
      </div>

      {expanded ? (
        <div className="space-y-4 border-t border-line/70 bg-subtle/40 px-4 py-4 sm:px-5">
          {detailQuery.isLoading ? (
            <p role="status" className="text-[12.5px] text-muted-foreground">Batafsil ma’lumot yuklanmoqda…</p>
          ) : detailQuery.isError ? (
            <div role="alert" className="flex flex-wrap items-center gap-2 text-[12.5px] text-destructive">
              Batafsil ma’lumotni yuklab bo‘lmadi.
              <Button variant="outline" size="sm" onClick={() => detailQuery.refetch()}>Qayta urinish</Button>
            </div>
          ) : (
            <>
              <PhotoGallery photos={data.photos} />

              <dl className="grid gap-x-6 gap-y-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
                <Info icon={PawPrint} label="Chorva turi">{LIVESTOCK_TYPE_LABELS[data.livestockType]}</Info>
                <Info icon={Layers} label="Zoti / jinsi">
                  {data.breed ?? '—'} · {LIVESTOCK_GENDER_LABELS[data.gender]}
                </Info>
                <Info icon={Layers} label="Yoshi / vazni">
                  {data.ageInMonths === null ? '—' : `${data.ageInMonths} oy`} · {data.weightKg === null ? '—' : `${data.weightKg} kg`}
                </Info>
                <Info icon={UserRound} label="Egasi (ID)"><span className="break-all font-mono text-[11.5px]">{data.ownerUserId}</span></Info>
                <Info icon={Phone} label="Telefon">
                  <a href={`tel:${data.contactPhone}`} className="hover:text-primary">{data.contactPhone}</a>
                </Info>
                <Info icon={CalendarDays} label="Yaratilgan">{dateFormatter.format(new Date(data.createdAt))}</Info>
                <Info icon={CalendarDays} label="Ko‘rib chiqqan admin">
                  {data.reviewedBy ? <span className="break-all font-mono text-[11.5px]">{data.reviewedBy}</span> : '—'}
                </Info>
                <Info icon={CalendarDays} label="Ko‘rib chiqilgan vaqt">
                  {data.reviewedAt ? dateFormatter.format(new Date(data.reviewedAt)) : '—'}
                </Info>
                <Info icon={UserRound} label="Egasi bloklangan">{data.isOwnerBlocked ? 'Ha' : 'Yo‘q'}</Info>
              </dl>

              <div className="rounded-xl border border-line bg-white p-4">
                <p className="text-[11.5px] font-semibold uppercase tracking-wide text-muted-foreground">Tavsif</p>
                <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-ink">{data.description}</p>
              </div>

              <LivestockModerationActions
                listingId={data.id}
                moderationStatus={data.moderationStatus}
                listingStatus={data.listingStatus}
                deletedAt={data.deletedAt}
              />
            </>
          )}
        </div>
      ) : null}
    </article>
  );
}

function PhotoGallery({ photos }: { photos: LivestockModeration['photos'] }) {
  if (photos.length === 0) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-dashed border-line bg-white px-4 py-4 text-[12px] text-muted-foreground">
        <ImageIcon className="h-4 w-4" aria-hidden="true" /> E’londa rasm yo‘q.
      </p>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {[...photos].sort((a, b) => a.displayOrder - b.displayOrder).map((photo) => (
        <div key={photo.id} className="relative overflow-hidden rounded-xl border border-line bg-white">
          <LivestockPhotoImage url={photo.url} authenticated className="aspect-[4/3] w-full object-cover" />
          {photo.primary ? (
            <span className="absolute left-1.5 top-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[9.5px] font-bold text-primary-foreground">
              Asosiy
            </span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function Info({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof PawPrint;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-0.5 min-w-0 text-[13px] font-semibold text-ink">{children}</dd>
    </div>
  );
}
