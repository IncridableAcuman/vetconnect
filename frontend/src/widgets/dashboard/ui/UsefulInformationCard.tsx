import { Activity, Droplets, Lightbulb, Syringe } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { DashboardIcon } from '../model/navigation';

/**
 * Static editorial content. There is no articles API yet, so the card is
 * explicitly labelled as tips rather than a live feed.
 */
const TIPS: readonly { title: string; text: string; icon: DashboardIcon }[] = [
  {
    title: 'Emlash jadvali',
    text: 'Mavsumiy emlashlarni veterinar bilan oldindan rejalashtiring.',
    icon: Syringe,
  },
  {
    title: 'Suv va ozuqa',
    text: 'Toza suv va balanslangan ozuqa — sog‘lom chorva asosi.',
    icon: Droplets,
  },
  {
    title: 'Erta belgilar',
    text: 'Ishtaha pasayishi yoki harorat o‘zgarishida mutaxassisga murojaat qiling.',
    icon: Activity,
  },
] as const;

export function UsefulInformationCard() {
  return (
    <section
      aria-labelledby="useful-info-heading"
      className="rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(13,43,29,0.04)] sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="useful-info-heading"
          className="flex items-center gap-2 text-[15px] font-bold tracking-tight text-ink"
        >
          <Lightbulb className="h-[18px] w-[18px] text-warning" aria-hidden="true" />
          Foydali ma’lumotlar
        </h2>
        <span className="rounded-full bg-subtle px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground">
          Maslahat
        </span>
      </div>

      <ul className="mt-3 divide-y divide-line">
        {TIPS.map((tip) => {
          const Icon = tip.icon;

          return (
            <li key={tip.title} className="flex gap-2.5 py-3 first:pt-1 last:pb-1">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-mint text-primary">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="text-[12.5px] font-semibold text-ink">{tip.title}</h3>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
                  {tip.text}
                </p>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-3 border-t border-line pt-3">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Bu maslahatlar statik tavsiyalar. Yangiliklar bo‘limi keyingi
          bosqichlarda qo‘shiladi.
        </p>
        <Link
          to="/#haqida"
          className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Platforma haqida
        </Link>
      </div>
    </section>
  );
}
