import { Link } from 'react-router-dom';
import { MapPin, Phone } from 'lucide-react';
import type { Veterinarian } from '@/entities/veterinarian';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';

export function VeterinarianCard({ veterinarian }: { veterinarian: Veterinarian }) {
  const fullName = `${veterinarian.firstName} ${veterinarian.lastName}`.trim();
  const location = [veterinarian.regionNameUz, veterinarian.districtNameUz, veterinarian.address]
    .filter(Boolean)
    .join(', ');
  const initials = `${veterinarian.firstName?.[0] ?? ''}${veterinarian.lastName?.[0] ?? ''}`
    .toUpperCase();

  return (
    <Card className="h-full flex flex-col border-line hover:border-primary/30 hover:shadow-md transition-all duration-200">
      <CardHeader className="p-0 pt-5 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <CardTitle className="text-base font-bold leading-tight">{fullName}</CardTitle>
            <p className="text-xs font-medium text-muted-foreground leading-none">
              {veterinarian.professionalTitle}
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#edf3ef] text-primary font-semibold text-sm shadow-sm">
            {initials || '?'}
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-5 pt-0 flex-1 flex flex-col gap-3">
        <dl className="grid gap-2 text-xs font-medium text-[#3d4b43] leading-none">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[#eef6ef] text-primary text-[10px]">
              <span className="[mask-image:radial-gradient(circle,currentColor_30%,transparent_70%)]" />
            </span>
            <span>{veterinarian.specialization}</span>
          </div>
          {location ? (
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="line-clamp-1 min-w-0">{location}</span>
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[#eef6ef] text-primary text-[10px]">
              <span className="[mask-image:radial-gradient(circle,currentColor_30%,transparent_70%)]" />
            </span>
            <span>{veterinarian.experienceYears} yil tajriba</span>
          </div>
        </dl>
      </CardContent>
      <div className="p-4 pt-0 border-t border-line flex items-center gap-2">
        <Link
          to={`/veterinarians/${veterinarian.id}`}
          className="flex-1 h-10 flex items-center justify-center rounded-lg text-sm font-semibold text-primary transition-colors hover:bg-mint hover:text-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Batafsil
        </Link>
        <a
          href={`tel:${veterinarian.phone}`}
          className="h-10 px-3 flex items-center justify-center gap-1.5 rounded-lg border border-primary/50 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 hover:text-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Phone className="h-4 w-4" aria-hidden="true" />
          {veterinarian.phone}
        </a>
      </div>
    </Card>
  );
}
