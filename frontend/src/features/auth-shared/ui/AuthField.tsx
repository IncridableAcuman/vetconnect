import type { ReactNode } from 'react';
import { Label } from '@/shared/ui/label';

/** Shared sizing for the enlarged, premium auth inputs. */
export const AUTH_INPUT_CLASS =
  'h-[54px] rounded-xl border-input/70 bg-white pl-11 pr-4 text-base shadow-[0_1px_3px_rgba(13,43,29,0.05)] transition-all duration-200 placeholder:text-muted-foreground/55 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15 focus-visible:ring-offset-0 aria-[invalid=true]:border-destructive aria-[invalid=true]:focus-visible:ring-destructive/15';

/** Slightly tighter variant used when the field sits in a two-column row. */
export const AUTH_INPUT_CLASS_COMPACT =
  'h-[52px] rounded-xl border-input/70 bg-white pl-11 pr-4 text-base shadow-[0_1px_3px_rgba(13,43,29,0.05)] transition-all duration-200 placeholder:text-muted-foreground/55 hover:border-primary/40 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15 focus-visible:ring-offset-0 aria-[invalid=true]:border-destructive aria-[invalid=true]:focus-visible:ring-destructive/15';

interface AuthFieldProps {
  id: string;
  label: string;
  /** Leading icon rendered inside the input on the left. */
  icon?: ReactNode;
  error?: string;
  /** Extra content (e.g. password strength meter) shown under the input. */
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * Labelled auth field with a leading icon, generous touch target and an
 * accessible inline error message.
 */
export function AuthField({ id, label, icon, error, footer, children }: AuthFieldProps) {
  return (
    <div className="space-y-2.5">
      <Label htmlFor={id} className="text-[15px] font-bold tracking-tight text-foreground">
        {label}
      </Label>
      <div className="group relative">
        {icon ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-muted-foreground/70 transition-colors group-focus-within:text-primary [&>svg]:h-5 [&>svg]:w-5"
          >
            {icon}
          </span>
        ) : null}
        {children}
      </div>
      {footer}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
