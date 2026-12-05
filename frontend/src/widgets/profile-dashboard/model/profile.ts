import type {
  AccountStatus,
  UserProfile,
  UserRole,
} from '@/entities/user/model';

export const ROLE_LABELS: Record<UserRole, string> = {
  USER: 'Foydalanuvchi',
  PROVIDER: 'Provayder',
  ADMIN: 'Administrator',
};

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  ACTIVE: 'Faol',
  BLOCKED: 'Bloklangan',
};

/** Highest-privilege role, used for the profile badge and summaries. */
export function primaryRole(user: Pick<UserProfile, 'roles'>): UserRole {
  if (user.roles.includes('ADMIN')) {
    return 'ADMIN';
  }
  if (user.roles.includes('PROVIDER')) {
    return 'PROVIDER';
  }
  return 'USER';
}

export function roleLabel(user: Pick<UserProfile, 'roles'>): string {
  return ROLE_LABELS[primaryRole(user)];
}

export function initials(firstName: string, lastName: string): string {
  return `${(firstName ?? '').charAt(0)}${(lastName ?? '').charAt(0)}`.toUpperCase();
}

/**
 * Formats an API `createdAt` value. Returns `null` when the backend did not
 * provide a usable timestamp, so the UI never invents a registration date.
 */
export function formatProfileDate(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat('uz-UZ', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}
