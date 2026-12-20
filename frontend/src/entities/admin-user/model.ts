import type { AccountStatus, RoleName } from '@/shared/types/auth';

/** One row of the administrative user directory (`GET /api/v1/admin/users`). */
export interface AdminUserSummary {
  id: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  email: string | null;
  roles: RoleName[];
  accountStatus: AccountStatus;
  createdAt: string;
}

/** Full record from `GET /api/v1/admin/users/{id}`. */
export interface AdminUserDetail extends AdminUserSummary {
  updatedAt: string;
}

export interface AdminUsersFilters {
  /** Free text matched against name, email and phone. */
  query?: string;
  role?: RoleName | 'ALL';
  status?: AccountStatus | 'ALL';
}

/** Request body for `POST /api/v1/admin/users`. */
export interface CreateAdminUserInput {
  phoneNumber: string;
  password: string;
  firstName: string;
  lastName: string;
  email?: string;
  roles: RoleName[];
}

/** Response of `POST /api/v1/admin/users/{id}/password-reset`. Never contains a token. */
export interface PasswordResetInitiation {
  userId: string;
  expiresAt: string;
}

/** Shared block/unblock response contract. */
export interface AdminModerationActionResponse {
  userId: string;
  action: 'BLOCK' | 'UNBLOCK';
  accountStatus: AccountStatus;
}

export type AdminUserAction = 'block' | 'unblock';

export type AdminUsersSort =
  | 'createdAt,desc'
  | 'createdAt,asc'
  | 'firstName,asc'
  | 'lastName,asc'
  | 'phoneNumber,asc';

export const DEFAULT_ADMIN_USERS_SORT: AdminUsersSort = 'createdAt,desc';

export const ROLE_LABELS: Record<RoleName, string> = {
  USER: 'Foydalanuvchi',
  PROVIDER: 'Provayder',
  ADMIN: 'Administrator',
};

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  ACTIVE: 'Faol',
  BLOCKED: 'Bloklangan',
};

export function adminUserName(user: Pick<AdminUserSummary, 'firstName' | 'lastName'>): string {
  return `${user.firstName} ${user.lastName}`.trim();
}
