import { Link } from 'react-router-dom';
import type { Pharmacy } from '@/entities/pharmacy';
import { Card, CardContent } from '@/shared/ui/card';

/** Public directory card. Only receives approved, non-internal pharmacy data. */
export function PharmacyCard({ pharmacy }: { pharmacy: Pharmacy }) {
  const location = [pharmacy.regionNameUz, pharmacy.districtNameUz, pharmacy.address]
    .filter(Boolean)
    .join(', ');

  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col gap-2 p-5 pt-5">
        <h3 className="text-lg font-semibold leading-tight">{pharmacy.name}</h3>
        {pharmacy.description ? (
          <p className="line-clamp-3 text-sm text-muted-foreground">{pharmacy.description}</p>
        ) : null}
        {location ? <p className="text-sm text-muted-foreground">{location}</p> : null}
        <p className="text-sm">
          <span className="font-medium">Tel:</span>{' '}
          <a href={`tel:${pharmacy.phone}`} className="hover:underline">
            {pharmacy.phone}
          </a>
        </p>
        <div className="mt-auto pt-2">
          <Link
            to={`/pharmacies/${pharmacy.id}`}
            className="text-sm font-medium text-primary hover:underline"
          >
            Ko'rish
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
