import { Link } from 'react-router-dom';
import { Clock, MapPin, Phone } from 'lucide-react';
import type { Pharmacy } from '@/entities/pharmacy';
import { Card, CardContent } from '@/shared/ui/card';

/** Public directory card. Only receives approved, non-internal pharmacy data. */
export function PharmacyCard({ pharmacy }: { pharmacy: Pharmacy }) {
  const location = [pharmacy.regionNameUz, pharmacy.districtNameUz, pharmacy.address]
    .filter(Boolean)
    .join(', ');

  return (
    <Card className="group relative h-full transition-shadow duration-300 hover:border-primary/30 hover:shadow-[0_18px_40px_-28px_rgba(13,43,29,0.55)]">
      <CardContent className="flex h-full flex-col gap-2 p-5 pt-5">
        <h3 className="text-lg font-semibold leading-tight">
          {/* Stretched link: the whole card opens the branch detail page. */}
          <Link
            to={`/pharmacies/${pharmacy.id}`}
            className="rounded-sm after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {pharmacy.name}
          </Link>
        </h3>
        {pharmacy.description ? (
          <p className="line-clamp-3 text-sm text-muted-foreground">{pharmacy.description}</p>
        ) : null}
        {location ? (
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{location}</span>
          </p>
        ) : null}
        <p className="flex items-center gap-1.5 text-sm">
          <Phone className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="font-medium">Tel:</span>{' '}
          <a
            href={`tel:${pharmacy.phone}`}
            className="relative z-10 rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {pharmacy.phone}
          </a>
        </p>
        <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-medium text-foreground">Ish vaqti:</span>{' '}
            {pharmacy.workingHours}
          </span>
        </p>
        <span className="mt-auto pt-2 text-sm font-medium text-primary">Ko'rish</span>
      </CardContent>
    </Card>
  );
}
