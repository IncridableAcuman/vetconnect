import { Link } from 'react-router-dom';
import { MapPin, Phone, Stethoscope } from 'lucide-react';
import type { Veterinarian } from '@/entities/veterinarian';
import { Card, CardContent } from '@/shared/ui/card';

export function VeterinarianCard({ veterinarian }: { veterinarian: Veterinarian }) {
  const fullName = `${veterinarian.firstName} ${veterinarian.lastName}`.trim();
  const location = [veterinarian.regionNameUz, veterinarian.districtNameUz, veterinarian.address]
    .filter(Boolean)
    .join(', ');

  return (
    <Card className="group relative h-full transition-shadow duration-300 hover:border-primary/30 hover:shadow-[0_18px_40px_-28px_rgba(13,43,29,0.55)]">
      <CardContent className="flex h-full flex-col gap-2 p-5 pt-5">
        <h3 className="text-lg font-semibold leading-tight">
          {/* Stretched link: the whole card opens the public profile. */}
          <Link
            to={`/veterinarians/${veterinarian.id}`}
            className="rounded-sm after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {fullName}
          </Link>
        </h3>
        <p className="text-sm text-muted-foreground">{veterinarian.professionalTitle}</p>
        <p className="flex items-start gap-1.5 text-sm">
          <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>
            <span className="font-medium">Mutaxassislik:</span> {veterinarian.specialization}
          </span>
        </p>
        <p className="text-sm">
          <span className="font-medium">Tajriba:</span> {veterinarian.experienceYears} yil
        </p>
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
            href={`tel:${veterinarian.phone}`}
            className="relative z-10 rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {veterinarian.phone}
          </a>
        </p>
        <span className="mt-auto pt-2 text-sm font-medium text-primary">Batafsil</span>
      </CardContent>
    </Card>
  );
}
