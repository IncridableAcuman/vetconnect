import type { ReactNode } from 'react';
import { ArrowRight, Inbox } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { FeaturedCopy } from '@/shared/i18n/messages';
import { Button } from '@/shared/ui/button';
import { cn } from '@/shared/lib/cn';
import { Skeleton } from '@/shared/ui/loading';

const SKELETON_COUNT = 3;

interface FeaturedSectionProps {
  /** Stable anchor id used by the public navigation. */
  id: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  copy: FeaturedCopy;
  icon: ReactNode;
  isLoading: boolean;
  isError: boolean;
  itemCount: number;
  onRetry: () => void;
  renderItems: () => ReactNode;
  tone?: 'default' | 'mint';
}

/**
 * Landing-page section for one public directory. Each section owns its own
 * loading/error/empty state so a failure in one API call never blocks the rest
 * of the landing page.
 */
export function FeaturedSection({
  id,
  title,
  description,
  ctaLabel,
  ctaHref,
  copy,
  icon,
  isLoading,
  isError,
  itemCount,
  onRetry,
  renderItems,
  tone = 'default',
}: FeaturedSectionProps) {
  const headingId = `${id}-heading`;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn(
        'scroll-mt-24 py-12 lg:py-16',
        tone === 'mint' ? 'bg-mint/60' : 'bg-white',
      )}
    >
      <div className="container">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-mint text-primary">
              {icon}
            </span>
            <h2
              id={headingId}
              className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-[1.7rem]"
            >
              {title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5b6a60] sm:text-[15px]">
              {description}
            </p>
          </div>

          <Button
            asChild
            variant="outline"
            className="w-fit shrink-0 rounded-full border-primary/40 bg-white px-5 text-sm font-semibold text-primary hover:bg-mint hover:text-primary"
          >
            <Link to={ctaHref}>
              {ctaLabel}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>

        {isLoading ? (
          <div
            role="status"
            aria-label={copy.loading}
            className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {Array.from({ length: SKELETON_COUNT }, (_, index) => (
              <div
                key={index}
                style={{ animationDelay: `${index * 60}ms` }}
                className="animate-stagger-in rounded-2xl border border-[#e3ebe5] bg-white p-5"
              >
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="mt-3 h-3 w-1/2" />
                <Skeleton className="mt-2 h-3 w-3/4" />
                <Skeleton className="mt-6 h-3 w-1/3" />
              </div>
            ))}
            <span className="sr-only">{copy.loading}</span>
          </div>
        ) : isError ? (
          <div
            role="alert"
            className="mt-6 flex flex-col items-start gap-3 rounded-2xl border border-danger/20 bg-danger-soft px-5 py-6 sm:flex-row sm:items-center sm:justify-between"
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
          <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-[#cfe0d3] bg-white px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-mint text-primary">
              <Inbox className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-base font-bold text-ink">{copy.emptyTitle}</p>
            <p className="mt-1 max-w-md text-sm text-[#5b6a60]">{copy.emptyText}</p>
            <Link
              to={ctaHref}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary/80"
            >
              {copy.emptyCta}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {renderItems()}
          </div>
        )}
      </div>
    </section>
  );
}
