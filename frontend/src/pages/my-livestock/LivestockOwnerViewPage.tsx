import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  Clock3,
  Layers,
  MapPin,
  PawPrint,
  Pencil,
  Phone,
  Power,
  RotateCcw,
  Tag,
  Trash2,
  UserRound,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  deleteLivestock,
  fetchMyLivestockDetail,
  LivestockPhotoImage,
  livestockQueryKeys,
  LIVESTOCK_GENDER_LABELS,
  LIVESTOCK_TYPE_LABELS,
  resubmitLivestock,
  updateLivestockStatus,
  type LivestockListingStatus,
} from '@/entities/livestock';
import { LocationLabel } from '@/entities/location';
import { LivestockPhotoManager } from '@/features/manage-livestock';
import { LivestockStatusBadges } from '@/entities/livestock';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';

const priceFormatter = new Intl.NumberFormat('uz-UZ');
const dateFormatter = new Intl.DateTimeFormat('uz-UZ', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Owner-facing management view (not the public detail page). */
export function LivestockOwnerViewPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const listingQuery = useQuery({
    queryKey: livestockQueryKeys.myListing(id),
    queryFn: () => fetchMyLivestockDetail(id),
    enabled: Boolean(id),
  });
  const listing = listingQuery.data;

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: livestockQueryKeys.all });
    await listingQuery.refetch();
  };

  const setStatus = useMutation({
    mutationFn: (status: LivestockListingStatus) => updateLivestockStatus(id, status),
    onSuccess: async () => { setActionError(null); setNotice('E’lon holati yangilandi.'); await invalidate(); },
    onError: (error) => setActionError(error instanceof ApiClientError ? error.message : 'Holatni o‘zgartirishda xatolik.'),
  });
  const resubmit = useMutation({
    mutationFn: () => resubmitLivestock(id),
    onSuccess: async () => { setActionError(null); setNotice('E’lon qayta moderatsiyaga yuborildi.'); await invalidate(); },
    onError: (error) => setActionError(error instanceof ApiClientError ? error.message : 'Qayta yuborishda xatolik.'),
  });
  const remove = useMutation({
    mutationFn: () => deleteLivestock(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: livestockQueryKeys.all });
      navigate('/profile/listings', { replace: true });
    },
    onError: (error) => { setConfirmDelete(false); setActionError(error instanceof ApiClientError ? error.message : 'E’lonni o‘chirishda xatolik.'); },
  });

  const busy = setStatus.isPending || resubmit.isPending || remove.isPending;

  if (listingQuery.isLoading) {
    return <p role="status" className="py-12 text-center text-muted-foreground">Yuklanmoqda…</p>;
  }
  if (listingQuery.isError || !listing) {
    return (
      <div role="alert" className="py-12 text-center">
        <p className="text-destructive">E’lon topilmadi yoki yuklashda xatolik.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/profile/listings')}>E’lonlarimga qaytish</Button>
      </div>
    );
  }

  const nextStatus: LivestockListingStatus = listing.listingStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';

  return (
    <div className="w-full space-y-5">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
        <Link to="/profile" className="transition-colors hover:text-primary">Bosh panel</Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <Link to="/profile/listings" className="transition-colors hover:text-primary">Mening e’lonlarim</Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="truncate font-semibold text-ink">{listing.title}</span>
      </nav>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[26px]">{listing.title}</h1>
            <LivestockStatusBadges moderationStatus={listing.moderationStatus} listingStatus={listing.listingStatus} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {LIVESTOCK_TYPE_LABELS[listing.livestockType]} · {listing.quantity} dona ·{' '}
            <span className="font-semibold text-primary">{priceFormatter.format(listing.price)} UZS</span>
          </p>
        </div>
        <Button variant="outline" onClick={() => navigate('/profile/listings')} className="h-10 rounded-xl border-line bg-white">
          <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" /> Ortga
        </Button>
      </header>

      {notice ? <p role="status" className="rounded-xl border border-success/20 bg-success-soft px-4 py-2.5 text-sm font-medium text-ink">{notice}</p> : null}
      {actionError ? <p role="alert" className="rounded-xl border border-danger/20 bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger">{actionError}</p> : null}

      {listing.moderationStatus === 'REJECTED' && listing.rejectionReason ? (
        <div role="alert" className="rounded-xl border border-danger/20 bg-danger-soft px-4 py-3">
          <p className="text-sm font-bold text-danger">Rad etish sababi</p>
          <p className="mt-0.5 text-[13px] text-danger">{listing.rejectionReason}</p>
          <p className="mt-1 text-[11.5px] text-danger/80">E’lonni tahrirlab, “Qayta yuborish” orqali yana moderatsiyaga topshiring.</p>
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_330px] xl:items-start">
        <div className="min-w-0 space-y-5">
          <section aria-label="Rasmlar" className="overflow-hidden rounded-2xl border border-line bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-bold text-ink">Rasmlar</h2>
              <span className="text-[11.5px] text-muted-foreground">{listing.photos.length}/5</span>
            </div>
            {listing.photos.length > 0 ? (
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {listing.photos.map((photo) => (
                  <div key={photo.id} className="relative overflow-hidden rounded-xl border border-line bg-subtle">
                    <LivestockPhotoImage url={photo.url} authenticated className="aspect-[4/3] w-full object-cover" />
                    {photo.primary ? (
                      <span className="absolute left-2 top-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">Asosiy</span>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-line bg-subtle px-4 py-6 text-center text-xs text-muted-foreground">
                Hozircha rasm yo‘q. Pastdan rasm yuklashingiz mumkin.
              </p>
            )}
            <div className="mt-4 border-t border-line/70 pt-4">
              <LivestockPhotoManager listingId={listing.id} photos={listing.photos} />
            </div>
          </section>

          <section aria-label="E’lon ma’lumotlari" className="overflow-hidden rounded-2xl border border-line bg-white">
            <h2 className="border-b border-line/70 px-5 py-4 text-[15px] font-bold text-ink">E’lon ma’lumotlari</h2>
            <dl className="grid gap-x-6 gap-y-4 px-5 py-5 sm:grid-cols-2">
              <Info icon={Tag} label="Narx">{priceFormatter.format(listing.price)} UZS</Info>
              <Info icon={PawPrint} label="Chorva turi">{LIVESTOCK_TYPE_LABELS[listing.livestockType]}</Info>
              <Info icon={UserRound} label="Jinsi">{LIVESTOCK_GENDER_LABELS[listing.gender]}</Info>
              <Info icon={PawPrint} label="Zoti">{listing.breed || '—'}</Info>
              <Info icon={Clock3} label="Yoshi">{listing.ageInMonths === null ? '—' : `${listing.ageInMonths} oy`}</Info>
              <Info icon={Tag} label="Vazni">{listing.weightKg === null ? '—' : `${listing.weightKg} kg`}</Info>
              <Info icon={Layers} label="Soni">{listing.quantity} dona</Info>
              <Info icon={Phone} label="Telefon">
                <a href={`tel:${listing.contactPhone}`} className="hover:text-primary">{listing.contactPhone}</a>
              </Info>
              <Info icon={MapPin} label="Joylashuv">
                <LocationLabel regionId={listing.regionId} districtId={listing.districtId} address={listing.address} />
              </Info>
              <Info icon={CalendarDays} label="Yaratilgan">{dateFormatter.format(new Date(listing.createdAt))}</Info>
              <Info icon={CalendarDays} label="Yangilangan">{dateFormatter.format(new Date(listing.updatedAt))}</Info>
            </dl>
            <div className="border-t border-line/70 px-5 py-4">
              <p className="text-[11.5px] font-semibold uppercase tracking-wide text-muted-foreground">Tavsif</p>
              <p className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-ink">{listing.description}</p>
            </div>
          </section>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-5">
          <div className="rounded-2xl border border-line bg-white p-4">
            <h2 className="text-[13px] font-bold text-ink">Amallar</h2>
            <div className="mt-3 grid gap-2">
              <Button onClick={() => navigate(`/profile/listings/${listing.id}/edit`)} disabled={busy}>
                <Pencil className="mr-2 h-4 w-4" aria-hidden="true" /> Tahrirlash
              </Button>
              {listing.moderationStatus === 'REJECTED' ? (
                <Button variant="outline" onClick={() => resubmit.mutate()} disabled={busy}>
                  <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" /> Qayta yuborish
                </Button>
              ) : null}
              <Button variant="outline" onClick={() => setStatus.mutate(nextStatus)} disabled={busy}>
                <Power className="mr-2 h-4 w-4" aria-hidden="true" />
                {listing.listingStatus === 'ACTIVE' ? 'Nofaol qilish' : 'Faollashtirish'}
              </Button>
              <Button variant="outline" className="text-danger hover:text-danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
                <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" /> O‘chirish
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-white p-4">
            <h2 className="text-[13px] font-bold text-ink">Moderatsiya holati</h2>
            <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">
              {listing.moderationStatus === 'PENDING'
                ? 'E’lon administrator ko‘rib chiqishi uchun navbatda. Tasdiqlangach ommaga chiqadi.'
                : listing.moderationStatus === 'APPROVED'
                  ? 'E’lon tasdiqlangan. Muhim ma’lumotlarni o‘zgartirsangiz, u qayta moderatsiyaga tushadi.'
                  : 'E’lon rad etilgan. Sababni tuzatib, qayta yuboring.'}
            </p>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Ushbu e’lonni o‘chirishni xohlaysizmi?"
        description={`“${listing.title}” o‘chiriladi va ommaga ko‘rinmaydi.`}
        confirmLabel="O‘chirish"
        destructive
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}

function Info({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Tag;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-0.5 min-w-0 text-[13.5px] font-semibold text-ink">{children}</dd>
    </div>
  );
}
