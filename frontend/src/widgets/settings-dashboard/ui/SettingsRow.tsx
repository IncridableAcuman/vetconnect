import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';

export type SettingsValueTone = 'neutral' | 'success' | 'danger' | 'muted';

const VALUE_TONE_CLASSES: Record<SettingsValueTone, string> = {
  neutral: 'bg-mint text-primary ring-primary/10',
  success: 'bg-success-soft text-success ring-success/15',
  danger: 'bg-danger-soft text-danger ring-danger/15',
  muted: 'bg-subtle text-[#4c5a51] ring-line',
};

interface SettingsValueProps {
  children: ReactNode;
  tone?: SettingsValueTone;
  className?: string;
}

/** Compact chip for the current value of a setting. */
export function SettingsValue({ children, tone = 'neutral', className }: SettingsValueProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ring-1',
        VALUE_TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

interface SettingsRowProps {
  title: string;
  description?: string;
  value?: ReactNode;
  action?: ReactNode;
  className?: string;
}

/** A single setting: title, explanation, current value and optional action. */
export function SettingsRow({
  title,
  description,
  value,
  action,
  className,
}: SettingsRowProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 border-b border-line py-4 first:pt-0 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6',
        className,
      )}
    >
      <div className="min-w-0">
        <p className="text-[13.5px] font-semibold text-ink">{title}</p>
        {description ? (
          <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>

      {value || action ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
          {value}
          {action}
        </div>
      ) : null}
    </div>
  );
}
