import { ImageIcon, MapPin, PawPrint } from 'lucide-react';
import {
  LIVESTOCK_GENDER_LABELS,
  LIVESTOCK_TYPE_LABELS,
} from '@/entities/livestock';
import type { LivestockFormValues } from '../model/livestockSchema';

interface LivestockDraftPreviewProps {
  values: Partial<LivestockFormValues>;
  regionName?: string;
  districtName?: string;
}

const priceFormatter = new Intl.NumberFormat('uz-UZ');

/**
 * Small, clearly-marked draft card. It only reflects values already typed into
 * the form - no fabricated marketplace data.
 */
export function LivestockDraftPreview({ values, regionName, districtName }: LivestockDraftPreviewProps) {
  const hasPrice = typeof values.price === 'number' && Number.isFinite(values.price);
  const typeLabel = values.livestockType ? LIVESTOCK_TYPE_LABELS[values.livestockType] : null;
  const genderLabel = values.gender ? LIVESTOCK_GENDER_LABELS[values.gender] : null;
  const location = [regionName, districtName].filter(Boolean).join(', ');

  return (
    <div className="rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(13,43,29,0.04)]">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-ink">Ko‘rinish</h3>
        <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
          Qoralama
        </span>
      </div>

      <div className="mt-3 overflow-hidden rounded-xl border border-line">
        <div className="flex h-28 items-center justify-center bg-gradient-to-br from-mint to-secondary">
          {values.title ? (
            <PawPrint className="h-9 w-9 text-primary/45" aria-hidden="true" />
          ) : (
            <ImageIcon className="h-8 w-8 text-primary/30" aria-hidden="true" />
          )}
        </div>
        <div className="space-y-1.5 p-3">
          <p className="line-clamp-2 text-sm font-bold leading-snug text-ink">
            {values.title?.trim() || 'Sarlavha kiritilmagan'}
          </p>
          <p className="text-base font-extrabold text-primary">
            {hasPrice ? `${priceFormatter.format(values.price as number)} UZS` : 'Narx kiritilmagan'}
          </p>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] font-medium text-muted-foreground">
            {typeLabel ? <span>{typeLabel}</span> : null}
            {values.quantity ? <span>· {values.quantity} dona</span> : null}
            {genderLabel ? <span>· {genderLabel}</span> : null}
          </div>
          {location ? (
            <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              {location}
            </p>
          ) : null}
        </div>
      </div>

      <p className="mt-2.5 text-[11px] leading-relaxed text-muted-foreground">
        Bu faqat qoralama ko‘rinish. E’lon administrator tekshiruvidan so‘ng ommaga chiqadi.
      </p>
    </div>
  );
}
