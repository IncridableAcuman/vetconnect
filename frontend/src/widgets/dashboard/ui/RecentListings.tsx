import { ArrowRight, PawPrint } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * The listings API does not exist yet, so the section intentionally renders an
 * empty state instead of demo rows. Real listings can be mapped into the list
 * below once the endpoint is available.
 */
export function RecentListings() {
  return (
    <section
      aria-labelledby="recent-listings-heading"
      className="rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(13,43,29,0.04)] sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="recent-listings-heading"
            className="text-[15px] font-bold tracking-tight text-ink"
          >
            So‘nggi e’lonlarim
          </h2>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">
            Joylashtirilgan chorva e’lonlari
          </p>
        </div>
        <Link
          to="/#chorva-elonlari"
          className="inline-flex items-center gap-1 rounded-md text-[12.5px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Chorva bozori
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-4 rounded-xl border border-dashed border-line bg-subtle px-4 py-7 text-center">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white text-primary ring-1 ring-line">
          <PawPrint className="h-5 w-5" aria-hidden="true" />
        </span>
        <h3 className="mt-3 text-[13.5px] font-bold text-ink">
          Hozircha e’lonlar yo‘q
        </h3>
        <p className="mx-auto mt-1 max-w-[360px] text-[12px] leading-relaxed text-muted-foreground">
          E’lonlar bo‘limi ishlab chiqilmoqda. Siz joylashtirgan e’lonlar shu
          yerda ko‘rinadi.
        </p>
        <Link
          to="/#chorva-elonlari"
          className="mt-4 inline-flex h-9 items-center justify-center rounded-full border border-primary/30 bg-white px-4 text-[12px] font-semibold text-primary transition-colors hover:bg-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Chorva bo‘limini ko‘rish
        </Link>
      </div>
    </section>
  );
}
