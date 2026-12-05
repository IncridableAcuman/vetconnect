import { cn } from '@/shared/lib/cn';
import { initials } from '../model/profile';

const SIZE_CLASSES = {
  md: 'h-10 w-10 text-[13px]',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-20 w-20 text-2xl sm:h-24 sm:w-24 sm:text-3xl',
} as const;

interface ProfileAvatarProps {
  firstName: string;
  lastName: string;
  size?: keyof typeof SIZE_CLASSES;
  className?: string;
}

/**
 * Initials-based avatar. The backend exposes no profile image, so this is the
 * single source of truth for the avatar; no external image is invented.
 */
export function ProfileAvatar({
  firstName,
  lastName,
  size = 'lg',
  className,
}: ProfileAvatarProps) {
  const label = initials(firstName, lastName);

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full bg-mint font-extrabold tracking-tight text-primary ring-1 ring-primary/15',
        SIZE_CLASSES[size],
        className,
      )}
    >
      {label || '—'}
    </span>
  );
}
