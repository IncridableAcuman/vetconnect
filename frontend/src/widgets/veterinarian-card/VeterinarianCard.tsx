import { Link } from 'react-router-dom';
import { ArrowRight, Briefcase, MapPin, Phone, Stethoscope } from 'lucide-react';
import type { Veterinarian } from '@/entities/veterinarian';
import { Card } from '@/shared/ui/card';

/**
 * Public veterinarian preview card. Only receives the public DTO fields
 * (approved, unblocked, non-deleted profiles). No rating, certificate or photo
 * is shown because the public API does not provide them.
 */
export function VeterinarianCard({ veterinarian }: { veterinarian: Veterinarian }) {
  const fullName = `${veterinarian.firstName} ${veterinarian.lastName}`.trim();
  const location = [veterinarian.regionNameUz, veterinarian.districtNameUz, veterinarian.address]
    .filter(Boolean)
    .join(', ');
  const initials = `${veterinarian.firstName?.[0] ?? ''}${veterinarian.lastName?.[0] ?? ''}`
    .toUpperCase();

  return (
    <Card className="flex h-full min-w-0 flex-col rounded-2xl border-line bg-white shadow-[0_1px_2px_rgba(13,43,29,0.04)] transition-[border-color,box-shadow,transform] duration-300 ease-expo hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_20px_40px_-24px_rgba(13,43,29,0.15)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-mint text-sm font-bold text-primary"
          >
            {initials || <Stethoscope className="h-5 w-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-base font-bold leading-snug text-ink [overflow-wrap:anywhere]">
              {fullName}
            </h3>
            {veterinarian.professionalTitle ? (
              <p className="mt-0.5 break-words text-xs font-medium text-muted-foreground">
                {veterinarian.professionalTitle}
              </p>
            ) : null}
          </div>
        </div>

        <dl className="grid gap-2 text-sm leading-snug text-[#3d4b43]">
          {veterinarian.specialization ? (
            <div className="flex items-start gap-2">
              <Stethoscope
                className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span className="min-w-0 break-words">{veterinarian.specialization}</span>
            </div>
          ) : null}
          {location ? (
            <div className="flex items-start gap-2 text-muted-foreground">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words [overflow-wrap:anywhere]">{location}</span>
            </div>
          ) : null}
          <div className="flex items-start gap-2">
            <Briefcase
              className="mt-0.5 h-4 w-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span className="min-w-0">{veterinarian.experienceYears} yil tajriba</span>
          </div>
          {veterinarian.phone ? (
            <div className="flex items-start gap-2">
              <Phone
                className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <a
                href={`tel:${veterinarian.phone}`}
                className="-my-1 inline-flex min-h-[28px] min-w-0 items-center break-all rounded-sm py-1 font-medium text-ink hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {veterinarian.phone}
              </a>
            </div>
          ) : null}
        </dl>
      </div>

      <div className="border-t border-line p-4">
        <Link
          to={`/veterinarians/${veterinarian.id}`}
          className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-mint px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
        >
          Batafsil
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      </div>
    </Card>
  );
}
