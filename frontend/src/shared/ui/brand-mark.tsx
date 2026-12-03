import { cn } from '@/shared/lib/cn';

interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={cn('h-9 w-9', className)}
    >
      <path
        d="M11 14c-2.2-2.6-4.6-2.9-6.3-.8M29 14c2.2-2.6 4.6-2.9 6.3-.8"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M9.5 20c-2.2.3-4.2-1.1-4.7-3.3M30.5 20c2.2.3 4.2-1.1 4.7-3.3"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M20 9.5c-6.1 0-10.6 4.5-10.6 10.9 0 6.6 4.8 11.6 10.6 11.6s10.6-5 10.6-11.6C30.6 14 26.1 9.5 20 9.5Z"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M15.5 13.5c1.5-1 2.9-1.4 4.5-1.4s3 .4 4.5 1.4"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <ellipse
        cx="20"
        cy="26"
        rx="5.6"
        ry="4.2"
        stroke="currentColor"
        strokeWidth="2.2"
      />
      <circle cx="17.8" cy="26" r="1" fill="currentColor" />
      <circle cx="22.2" cy="26" r="1" fill="currentColor" />
    </svg>
  );
}
