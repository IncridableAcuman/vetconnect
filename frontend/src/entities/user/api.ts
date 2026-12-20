import { apiGet, apiPost, apiPut } from '@/shared/api/apiClient';
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  ResetPasswordInput,
  UpdateProfileInput,
} from '@/shared/types/auth';
import type { UserProfile } from './model';

export const userQueryKeys = {
  current: ['users', 'me'] as const,
};

export function fetchCurrentUser(): Promise<UserProfile> {
  return apiGet<UserProfile>('/users/me');
}

export function updateCurrentUser(input: UpdateProfileInput): Promise<UserProfile> {
  return apiPut<UserProfile>('/users/me', input);
}

/** Authenticated password change; the account comes from the bearer token. */
export function changePassword(input: ChangePasswordInput): Promise<void> {
  return apiPut<void>('/users/me/password', input);
}

/** Always resolves, whether or not the address belongs to an account. */
export function requestPasswordReset(input: ForgotPasswordInput): Promise<void> {
  return apiPost<void>('/auth/forgot-password', input);
}

export function resetPassword(input: ResetPasswordInput): Promise<void> {
  return apiPost<void>('/auth/reset-password', input);
}
