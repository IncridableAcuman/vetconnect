import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';

interface SettingsSectionProps {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Active settings section: a labelled region with one heading level for the
 * section and cards using the heading level below it.
 */
export function SettingsSection({
  id,
  title,
  description,
  children,
  className,
}: SettingsSectionProps) {
  const headingId = `${id}-heading`;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn('min-w-0', className)}
    >
      <div className="min-w-0">
        <h2
          id={headingId}
          className="text-[1.0625rem] font-extrabold leading-tight tracking-tight text-ink sm:text-[1.125rem]"
        >
          {title}
        </h2>
        {description ? (
          <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>

      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}
