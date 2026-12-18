import type { ReactNode } from 'react';
import { ArrowRight, Inbox } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { FeaturedLivestockCopy } from '@/shared/i18n/messages';
import { BrandMark } from '@/shared/ui/brand-mark';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/loading';

const SKELETON_COUNT = 4;

/** Card grid shared by every state so the section never shifts between them. */
const GRID = 'mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:mt-10 lg:grid-cols-3 lg:gap-6 xl:grid-cols-4';

interface FeaturedLivestockSectionProps {
  /** Stable anchor id used by the public navigation. */
  id: string;
  copy: FeaturedLivestockCopy;
  ctaHref: string;
  isLoading: boolean;
  isError: boolean;
  itemCount: number;
  onRetry: () => void;
  renderItems: () => ReactNode;
}

/**
 * Landing-page livestock showcase backed exclusively by the public livestock
 * endpoint (approved + active + unblocked + non-deleted listings only). Loading,
 * error and empty states stay local to the section so a failure never breaks
 * the rest of the homepage.
 */
export function FeaturedLivestockSection({
  id,
  copy,
  ctaHref,
  isLoading,
  isError,
  itemCount,
  onRetry,
  renderItems,
}: FeaturedLivestockSectionProps) {
  const headingId = `${id}-heading`;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className="scroll-mt-24 bg-white py-12 lg:py-16"
    >
      <div className="container">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-mint text-primary">
                <BrandMark className="h-[22px] w-[22px]" aria-hidden="true" />
              </span>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary sm:text-[13px]">
                {copy.eyebrow}
              </p>
            </div>
            <h2
              id={headingId}
              className="mt-3 break-words text-[1.75rem] font-extrabold leading-tight tracking-tight text-ink sm:text-4xl"
            >
              {copy.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#5b6a60] sm:text-base">
              {copy.description}
            </p>
          </div>

          <Button
            asChild
            variant="outline"
            className="h-11 w-full shrink-0 rounded-full border-primary/40 bg-white px-5 text-sm font-semibold text-primary hover:bg-mint hover:text-primary sm:w-fit"
          >
            <Link to={ctaHref}>
              {copy.allListingsCta}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>

        {isLoading ? (
          <div role="status" aria-label={copy.loading} className={GRID}>
            {Array.from({ length: SKELETON_COUNT }, (_, index) => (
              <div
                key={index}
                style={{ animationDelay: `${index * 60}ms` }}
                className="animate-stagger-in overflow-hidden rounded-2xl border border-line bg-white shadow-sm"
              >
                <Skeleton className="aspect-[4/3] w-full rounded-t-2xl" />
                <div className="p-4 sm:p-5">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="mt-3 h-5 w-1/2" />
                  <Skeleton className="mt-3 h-3 w-2/3" />
                  <Skeleton className="mt-5 h-4 w-20" />
                </div>
              </div>
            ))}
            <span className="sr-only">{copy.loading}</span>
          </div>
        ) : isError ? (
          <div
            role="alert"
            className="mt-8 flex flex-col items-start gap-3 rounded-2xl border border-danger/20 bg-danger-soft px-5 py-6 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-sm font-medium text-danger">{copy.errorText}</p>
            <Button
              type="button"
              variant="outline"
              onClick={onRetry}
              className="rounded-full border-danger/30 bg-white text-danger hover:bg-white hover:text-danger"
            >
              {copy.retry}
            </Button>
          </div>
        ) : itemCount === 0 ? (
          <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-[#cfe0d3] bg-white px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-mint text-primary">
              <Inbox className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-base font-bold text-ink">{copy.emptyTitle}</p>
            <p className="mt-1 max-w-md text-sm text-[#5b6a60]">{copy.emptyText}</p>
            <Link
              to={ctaHref}
              className="mt-4 inline-flex items-center gap-1.5 rounded-sm text-sm font-semibold text-primary hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {copy.emptyCta}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className={GRID}>{renderItems()}</div>
        )}
      </div>
    </section>
  );
}
