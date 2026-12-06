import {
  CalendarDays,
  Eye,
  PawPrint,
  Pencil,
  Power,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  LivestockPhotoImage,
  LivestockStatusBadges,
  LIVESTOCK_TYPE_LABELS,
  type LivestockListingStatus,
  type LivestockOwner,
} from '@/entities/livestock';
import { LocationLabel } from '@/entities/location';
import { Button } from '@/shared/ui/button';

const priceFormatter = new Intl.NumberFormat('uz-UZ');
const dateFormatter = new Intl.DateTimeFormat('uz-UZ', { day: 'numeric', month: 'short', year: 'numeric' });

interface LivestockOwnerCardProps {
  listing: LivestockOwner;
  busy?: boolean;
  onView: () => void;
  onEdit: () => void;
  onResubmit: () => void;
  onStatus: (status: LivestockListingStatus) => void;
  onDelete: () => void;
}

export function LivestockOwnerCard({
  listing,
  busy = false,
  onView,
  onEdit,
  onResubmit,
  onStatus,
  onDelete,
}: LivestockOwnerCardProps) {
  const primary = listing.photos.find((photo) => photo.primary) ?? listing.photos[0];
  const rejected = listing.moderationStatus === 'REJECTED';
  const nextStatus = listing.listingStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(13,43,29,0.04)]">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:p-5">
        <ListingThumb imageUrl={primary?.url} />

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-bold text-ink">{listing.title}</h2>
              <p className="mt-0.5 text-[12px] text-muted-foreground">
                {LIVESTOCK_TYPE_LABELS[listing.livestockType]} · {listing.quantity} dona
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

          {rejected && listing.rejectionReason ? (
            <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-[12px] font-medium text-danger">
              Rad etish sababi: {listing.rejectionReason}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <Button type="button" size="sm" variant="outline" onClick={onView} disabled={busy}>
              <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Ko‘rish
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={onEdit} disabled={busy}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Tahrirlash
            </Button>
            {rejected ? (
              <Button type="button" size="sm" onClick={onResubmit} disabled={busy}>
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Qayta yuborish
              </Button>
            ) : null}
            <Button type="button" size="sm" variant="outline" onClick={() => onStatus(nextStatus)} disabled={busy}>
              <Power className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {listing.listingStatus === 'ACTIVE' ? 'Nofaol qilish' : 'Faollashtirish'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-danger hover:text-danger"
              onClick={onDelete}
              disabled={busy}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> O‘chirish
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}

function ListingThumb({ imageUrl }: { imageUrl?: string }) {
  if (!imageUrl) {
    return (
      <div className="flex h-24 w-full shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-mint to-secondary text-primary/40 sm:h-[104px] sm:w-36">
        <PawPrint className="h-8 w-8" aria-hidden="true" />
      </div>
    );
  }
  return (
    <LivestockPhotoImage
      url={imageUrl}
      authenticated
      className="h-24 w-full shrink-0 rounded-xl object-cover sm:h-[104px] sm:w-36"
    />
  );
}
