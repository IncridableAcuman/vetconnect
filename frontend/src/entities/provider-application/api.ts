import { apiGet, apiPost } from '@/shared/api/apiClient';
import type { ProviderApplication } from './model';

export const providerApplicationQueryKeys = {
  mine: ['users', 'me', 'provider-applications'] as const,
};

export function fetchMyProviderApplications(): Promise<ProviderApplication[]> {
  return apiGet<ProviderApplication[]>('/users/me/provider-applications');
}

export function submitProviderApplication(
  applicationNote: string,
): Promise<ProviderApplication> {
  return apiPost<ProviderApplication>('/users/me/provider-applications', {
    applicationNote,
  });
}
