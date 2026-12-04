import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import type { Livestock } from '@/entities/livestock';
import { LIVESTOCK_GENDER_LABELS, LIVESTOCK_TYPE_LABELS } from '@/entities/livestock';
import { Card, CardContent } from '@/shared/ui/card';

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

export function LivestockCard({ listing }: { listing: Livestock }) {
  const location = [listing.regionNameUz, listing.districtNameUz, listing.address]
    .filter(Boolean)
    .join(', ');
  const photo = listing.photos.find((p) => p.primary) ?? listing.photos[0];
  const age = formatLivestockAge(listing.ageInMonths);

  return (
    <Card className="group relative h-full overflow-hidden transition-shadow duration-300 hover:border-primary/30 hover:shadow-[0_18px_40px_-28px_rgba(13,43,29,0.55)]">
      {photo ? (
        <img
          src={photo.url}
          alt={listing.title}
          loading="lazy"
          className="h-40 w-full object-cover"
        />
      ) : null}
      <CardContent className="flex h-full flex-col gap-2 p-5 pt-5">
        <h3 className="text-lg font-semibold leading-tight">
          {/* Stretched link: the whole card opens the public listing. */}
          <Link
            to={`/livestock/${listing.id}`}
            className="rounded-sm after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {listing.title}
          </Link>
        </h3>
        <p className="text-sm text-muted-foreground">
          {LIVESTOCK_TYPE_LABELS[listing.livestockType]}
          {listing.breed ? ` · ${listing.breed}` : ''} ·{' '}
          {LIVESTOCK_GENDER_LABELS[listing.gender]}
          {age ? ` · ${age}` : ''}
        </p>
        <p className="text-sm font-semibold text-ink">
          {listing.price.toLocaleString('uz-UZ')} UZS
          {listing.quantity > 1 ? ` · ${listing.quantity} dona` : ''}
        </p>
        {location ? (
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{location}</span>
          </p>
        ) : null}
        <span className="mt-auto pt-2 text-sm font-medium text-primary">Ko'rish</span>
      </CardContent>
    </Card>
  );
}
