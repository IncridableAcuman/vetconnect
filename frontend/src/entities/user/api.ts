import { apiGet, apiPut } from '@/shared/api/apiClient';
import type { UpdateProfileInput } from '@/shared/types/auth';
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
