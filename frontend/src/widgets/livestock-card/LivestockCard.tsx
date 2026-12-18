import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import type { Livestock } from '@/entities/livestock';
import { LIVESTOCK_TYPE_LABELS, resolvePhotoUrl } from '@/entities/livestock';
import { cn } from '@/shared/lib/cn';

const FALLBACK_IMAGE = '/images/livestock-placeholder.svg';

export function formatLivestockAge(ageInMonths: number | null): string | null {
  if (ageInMonths === null) {
    return null;
  }
  if (ageInMonths < 12) {
    return `${ageInMonths} oy`;
  }
  const years = Math.floor(ageInMonths / 12);
  const months = ageInMonths % 12;
  return months === 0 ? `${years} yosh` : `${years} yosh ${months} oy`;
}

/** Short Uzbek relative label; the exact date stays available in the tooltip. */
export function formatRelativeTime(iso: string, now: Date = new Date()): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;

  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 0) return null;

  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'hozir';
  if (minutes < 60) return `${minutes} daqiqa oldin`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} soat oldin`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} kun oldin`;
  if (days < 30) return `${Math.floor(days / 7)} hafta oldin`;
  if (days < 365) return `${Math.floor(days / 30)} oy oldin`;
  return `${Math.floor(days / 365)} yil oldin`;
}

export function formatListingDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}.${date.getFullYear()}`;
}

/**
 * Public directory card. Only receives approved, active, non-internal listing
 * data from the public API; the whole card links to the public detail route.
 */
export function LivestockCard({ listing, className }: { listing: Livestock; className?: string }) {
  const [imageFailed, setImageFailed] = useState(false);
  const location = [listing.regionNameUz, listing.districtNameUz].filter(Boolean).join(', ');
  const photo = listing.photos.find((p) => p.primary) ?? listing.photos[0];
  const age = formatLivestockAge(listing.ageInMonths);
  const relativeTime = formatRelativeTime(listing.createdAt);
  const exactDate = formatListingDate(listing.createdAt);
  const price = listing.price.toLocaleString('uz-UZ');

  return (
    <article
      className={cn(
        'group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(13,43,29,0.04)] transition-[transform,border-color,box-shadow] duration-300 ease-expo hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_20px_40px_-24px_rgba(13,43,29,0.15)] motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        className,
      )}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-mint">
        {photo && !imageFailed ? (
          <img
            src={resolvePhotoUrl(photo.url)}
            alt={listing.title}
            loading="lazy"
            decoding="async"
            onError={() => setImageFailed(true)}
            className="h-full w-full object-cover transition-transform duration-500 ease-expo group-hover:scale-[1.04]"
          />
        ) : (
          <img
            src={FALLBACK_IMAGE}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        )}
        <span className="absolute left-3 top-3 inline-flex items-center rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-primary shadow-sm backdrop-blur">
          {LIVESTOCK_TYPE_LABELS[listing.livestockType]}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3 className="line-clamp-2 text-base font-bold leading-snug tracking-tight text-ink sm:text-lg">
          {listing.title}
        </h3>

        {listing.breed || age ? (
          <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
            {[listing.breed, age].filter(Boolean).join(' · ')}
          </p>
        ) : null}

        <p className="mt-2 flex items-baseline gap-1.5">
          <span className="text-lg font-extrabold tracking-tight text-ink sm:text-xl">
            {price} {listing.currency || 'UZS'}
          </span>
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground sm:text-[13px]">
          {location ? (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{location}</span>
            </span>
          ) : null}
          {relativeTime ? (
            <time
              dateTime={listing.createdAt}
              title={exactDate}
              className="inline-flex items-center gap-1.5"
            >
              <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {relativeTime}
            </time>
          ) : null}
        </div>

      </div>

      <div className="border-t border-line p-4">
        <Link
          to={`/livestock/${listing.id}`}
          className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-mint px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
        >
          Ko&apos;rish
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
