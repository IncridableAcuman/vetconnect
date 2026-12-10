import { apiGet, apiPost } from '@/shared/api/apiClient';
import type { PageResponse } from '@/shared/types/api';
import type {
  AdminProviderApplicationDetail,
  AdminProviderApplicationSummary,
  ProviderApplication,
  ProviderApplicationFilters,
  ProviderApplicationSort,
} from './model';
import { DEFAULT_PROVIDER_APPLICATION_SORT } from './model';

export const providerApplicationQueryKeys = {
  mine: ['users', 'me', 'provider-applications'] as const,
  adminAll: ['admin', 'provider-applications'] as const,
  adminLists: () => [...providerApplicationQueryKeys.adminAll, 'list'] as const,
  adminList: (
    filters: ProviderApplicationFilters,
    page: number,
    size: number,
    sort: ProviderApplicationSort,
  ) => [...providerApplicationQueryKeys.adminLists(), { filters, page, size, sort }] as const,
  adminDetails: () => [...providerApplicationQueryKeys.adminAll, 'detail'] as const,
  adminDetail: (id: string) => [...providerApplicationQueryKeys.adminDetails(), id] as const,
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

function adminSearchParams(
  filters: ProviderApplicationFilters,
  page: number,
  size: number,
  sort: ProviderApplicationSort,
): string {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('size', String(size));
  params.set('sort', sort);
  if (filters.query?.trim()) params.set('q', filters.query.trim());
  if (filters.status && filters.status !== 'ALL') params.set('status', filters.status);
  return params.toString();
}

export function fetchAdminProviderApplications(
  filters: ProviderApplicationFilters,
  page: number,
  size: number,
  sort: ProviderApplicationSort = DEFAULT_PROVIDER_APPLICATION_SORT,
): Promise<PageResponse<AdminProviderApplicationSummary>> {
  return apiGet<PageResponse<AdminProviderApplicationSummary>>(
    `/admin/identity/provider-applications?${adminSearchParams(filters, page, size, sort)}`,
  );
}

export function fetchAdminProviderApplication(
  id: string,
): Promise<AdminProviderApplicationDetail> {
  return apiGet<AdminProviderApplicationDetail>(
    `/admin/identity/provider-applications/${id}`,
  );
}

export function approveProviderApplication(id: string): Promise<ProviderApplication> {
  return apiPost<ProviderApplication>(
    `/admin/identity/provider-applications/${id}/approve`,
  );
}

export function rejectProviderApplication(
  id: string,
  reason: string,
): Promise<ProviderApplication> {
  return apiPost<ProviderApplication>(
    `/admin/identity/provider-applications/${id}/reject`,
    { reason },
  );
}
