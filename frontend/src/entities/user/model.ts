import type {
  AccountStatus,
  AuthUser,
  RoleName,
  UpdateProfileInput,
} from '@/shared/types/auth';

export type UserProfile = AuthUser;
export type UserRole = RoleName;
export type { AccountStatus, UpdateProfileInput };

export function hasRole(user: UserProfile | null, role: UserRole): boolean {
  return user?.roles.includes(role) ?? false;
}

export function displayName(user: Pick<UserProfile, 'firstName' | 'lastName'>): string {
  return `${user.firstName} ${user.lastName}`.trim();
}
