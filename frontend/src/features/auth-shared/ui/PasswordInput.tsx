import * as React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input, type InputProps } from '@/shared/ui/input';
import { cn } from '@/shared/lib/cn';

interface PasswordInputProps extends InputProps {
  showPassword: boolean;
  onTogglePassword: () => void;
}

/**
 * Password input with an icon visibility toggle. The toggle keeps the
 * long-standing English accessible labels ("Show password" / "Hide password").
 */
export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, showPassword, onTogglePassword, type, ...props }, ref) => (
    <>
      <Input
        ref={ref}
        type={showPassword ? 'text' : 'password'}
        className={cn('pr-12', className)}
        {...props}
      />
      <button
        type="button"
        onClick={onTogglePassword}
        aria-pressed={showPassword}
        aria-label={showPassword ? 'Hide password' : 'Show password'}
        className="absolute right-1.5 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground/70 transition-colors hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        {showPassword ? (
          <EyeOff className="h-5 w-5" aria-hidden="true" />
        ) : (
          <Eye className="h-5 w-5" aria-hidden="true" />
        )}
      </button>
    </>
  ),
);
PasswordInput.displayName = 'PasswordInput';
