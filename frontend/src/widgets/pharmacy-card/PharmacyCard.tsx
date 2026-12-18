import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Cross, MapPin, Phone } from 'lucide-react';
import type { Pharmacy } from '@/entities/pharmacy';
import { Card } from '@/shared/ui/card';

/**
 * Public directory card. Only receives approved, unblocked, non-deleted pharmacy
 * data from the public API. No logo or branch list is shown because the public
 * contract does not provide them; each record is one branch.
 */
export function PharmacyCard({ pharmacy }: { pharmacy: Pharmacy }) {
  const location = [pharmacy.regionNameUz, pharmacy.districtNameUz, pharmacy.address]
    .filter(Boolean)
    .join(', ');

  return (
    <Card className="group relative flex h-full min-w-0 flex-col rounded-2xl border-line bg-white shadow-[0_1px_2px_rgba(13,43,29,0.04)] transition-[border-color,box-shadow,transform] duration-300 ease-expo hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_20px_40px_-24px_rgba(13,43,29,0.15)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-info-soft text-info"
          >
            <Cross className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-base font-bold leading-snug text-ink [overflow-wrap:anywhere]">
              {pharmacy.name}
            </h3>
            {pharmacy.description ? (
              <p className="mt-1 line-clamp-2 break-words text-sm leading-relaxed text-muted-foreground">
                {pharmacy.description}
              </p>
            ) : null}
          </div>
        </div>

        <dl className="grid gap-2 text-sm leading-snug">
          {location ? (
            <div className="flex items-start gap-2 text-muted-foreground">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words [overflow-wrap:anywhere]">{location}</span>
            </div>
          ) : null}
          {pharmacy.phone ? (
            <div className="flex items-start gap-2 text-muted-foreground">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0">
                <span className="font-medium text-foreground">Tel:</span>{' '}
                <a
                  href={`tel:${pharmacy.phone}`}
                  className="relative z-10 -my-1 inline-flex min-h-[28px] items-center break-all py-1 font-medium text-ink hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {pharmacy.phone}
                </a>
              </span>
            </div>
          ) : null}
          {pharmacy.workingHours ? (
            <div className="flex items-start gap-2 text-muted-foreground">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                <span className="font-medium text-foreground">Ish vaqti:</span>{' '}
                {pharmacy.workingHours}
              </span>
            </div>
          ) : null}
        </dl>
      </div>

      <div className="border-t border-line p-4">
        <Link
          to={`/pharmacies/${pharmacy.id}`}
          className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-mint px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
        >
          Ko'rish
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      </div>
    </Card>
  );
}
