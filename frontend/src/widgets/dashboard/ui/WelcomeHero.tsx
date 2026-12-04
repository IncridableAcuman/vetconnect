import { ArrowRight, Sprout } from 'lucide-react';
import { Link } from 'react-router-dom';

interface WelcomeHeroProps {
  firstName: string;
}

export function WelcomeHero({ firstName }: WelcomeHeroProps) {
  return (
    <section
      aria-labelledby="welcome-heading"
      className="overflow-hidden rounded-2xl border border-[#dcebdf] bg-mint sm:rounded-3xl"
    >
      <div className="grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div className="relative z-10 p-5 sm:p-7 lg:py-9 lg:pl-8 lg:pr-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-primary ring-1 ring-primary/10">
            <Sprout className="h-3.5 w-3.5" aria-hidden="true" />
            Boshqaruv paneli
          </span>

          <h2
            id="welcome-heading"
            className="mt-3 text-[1.5rem] font-extrabold leading-[1.2] tracking-tight text-ink sm:text-[1.85rem]"
          >
            Xush kelibsiz, <span className="text-primary">{firstName}</span>!
          </h2>
          <p className="mt-2.5 max-w-[420px] text-[13.5px] leading-relaxed text-[#4c5a51] sm:text-sm">
            Veterinar, dorixona va chorva e’lonlari endi bitta joyda. Kerakli
            bo‘limni tanlab, ishni davom ettiring.
          </p>

          <Link
            to="/#xizmatlar"
            className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-mint"
          >
            Xizmatlarni ko‘rish
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="px-5 pb-5 sm:px-7 sm:pb-7 lg:flex lg:items-center lg:py-5 lg:pl-0 lg:pr-5">
          <div className="relative h-32 w-full overflow-hidden rounded-xl sm:h-44 lg:h-full lg:min-h-[210px] lg:rounded-2xl">
            <img
              src="/images/hero-cattle.jpg"
              alt="Yaylovda o‘tlab yurgan qoramol"
              width={960}
              height={640}
              loading="eager"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover object-[58%_center]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-mint/60 via-transparent to-transparent lg:from-mint"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
