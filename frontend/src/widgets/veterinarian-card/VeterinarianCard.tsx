import { Link } from 'react-router-dom';
import type { Veterinarian } from '@/entities/veterinarian';
import { Card, CardContent } from '@/shared/ui/card';

export function VeterinarianCard({ veterinarian }: { veterinarian: Veterinarian }) {
  const fullName = `${veterinarian.firstName} ${veterinarian.lastName}`.trim();
  const location = [veterinarian.regionNameUz, veterinarian.districtNameUz, veterinarian.address]
    .filter(Boolean)
    .join(', ');

  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col gap-2 p-5 pt-5">
        <h3 className="text-lg font-semibold leading-tight">{fullName}</h3>
        <p className="text-sm text-muted-foreground">{veterinarian.professionalTitle}</p>
        <p className="text-sm">
          <span className="font-medium">Mutaxassislik:</span> {veterinarian.specialization}
        </p>
        <p className="text-sm">
          <span className="font-medium">Tajriba:</span> {veterinarian.experienceYears} yil
        </p>
        {location ? <p className="text-sm text-muted-foreground">{location}</p> : null}
        <p className="text-sm">
          <span className="font-medium">Tel:</span>{' '}
          <a href={`tel:${veterinarian.phone}`} className="hover:underline">
            {veterinarian.phone}
          </a>
        </p>
        <div className="mt-auto pt-2">
          <Link
            to={`/veterinarians/${veterinarian.id}`}
            className="text-sm font-medium text-primary hover:underline"
          >
            Batafsil
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
