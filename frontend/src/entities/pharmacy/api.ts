import { apiDelete, apiGet, apiPost, apiPut } from '@/shared/api/apiClient';
import type { PageResponse } from '@/shared/types/api';
import type {
  Pharmacy,
  PharmacyApprovalStatus,
  PharmacyBranch,
  PharmacyBranchInput,
  PharmacyFilters,
  PharmacyModeration,
} from './model';

export const pharmacyQueryKeys = {
  all: ['pharmacies'] as const,
  lists: () => [...pharmacyQueryKeys.all, 'list'] as const,
  list: (filters: PharmacyFilters, page: number, size: number, sort?: string) =>
    [...pharmacyQueryKeys.lists(), { filters, page, size, sort }] as const,
  details: () => [...pharmacyQueryKeys.all, 'detail'] as const,
  detail: (id: string) => [...pharmacyQueryKeys.details(), id] as const,
  myBranches: ['pharmacies', 'me'] as const,
  myBranch: (id: string) => ['pharmacies', 'me', id] as const,
  moderation: (
    status: PharmacyApprovalStatus | 'ALL',
    page: number,
    size: number,
    active?: boolean,
    deleted?: boolean,
  ) => ['pharmacies', 'moderation', { status, page, size, active, deleted }] as const,
  moderationDetail: (id: string) => ['pharmacies', 'moderation', 'detail', id] as const,
};

function toSearchParams(filters: PharmacyFilters, page: number, size: number, sort?: string): string {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('size', String(size));
  if (filters.name?.trim()) params.set('name', filters.name.trim());
  if (filters.regionId) params.set('regionId', filters.regionId);
  if (filters.districtId) params.set('districtId', filters.districtId);
  if (sort) params.set('sort', sort);
  return params.toString();
}

// ---------------- Public directory ----------------

export function fetchPharmacies(
  filters: PharmacyFilters,
  page: number,
  size: number,
  sort?: string,
): Promise<PageResponse<Pharmacy>> {
  return apiGet<PageResponse<Pharmacy>>(`/pharmacies?${toSearchParams(filters, page, size, sort)}`);
}

export function fetchPharmacy(id: string): Promise<Pharmacy> {
  return apiGet<Pharmacy>(`/pharmacies/${id}`);
}

// ---------------- Provider self-service (multiple branches per provider) ----------------

export function fetchMyPharmacyBranches(): Promise<PageResponse<PharmacyBranch>> {
  return apiGet<PageResponse<PharmacyBranch>>('/provider/pharmacies');
}

export function fetchMyPharmacyBranch(id: string): Promise<PharmacyBranch> {
  return apiGet<PharmacyBranch>(`/provider/pharmacies/${id}`);
}

export function createMyPharmacyBranch(input: PharmacyBranchInput): Promise<PharmacyBranch> {
  return apiPost<PharmacyBranch>('/provider/pharmacies', input);
}

export function updateMyPharmacyBranch(id: string, input: PharmacyBranchInput): Promise<PharmacyBranch> {
  return apiPut<PharmacyBranch>(`/provider/pharmacies/${id}`, input);
}

export function resubmitMyPharmacyBranch(id: string): Promise<PharmacyBranch> {
  return apiPost<PharmacyBranch>(`/provider/pharmacies/${id}/resubmit`);
}

export function activateMyPharmacyBranch(id: string): Promise<PharmacyBranch> {
  return apiPost<PharmacyBranch>(`/provider/pharmacies/${id}/activate`);
}

export function deactivateMyPharmacyBranch(id: string): Promise<PharmacyBranch> {
  return apiPost<PharmacyBranch>(`/provider/pharmacies/${id}/deactivate`);
}

export function deleteMyPharmacyBranch(id: string): Promise<void> {
  return apiDelete<void>(`/provider/pharmacies/${id}`);
}

// ---------------- Admin moderation ----------------

export function fetchModerationPharmacies(
  status: PharmacyApprovalStatus | 'ALL',
  page: number,
  size: number,
  options?: { active?: boolean; deleted?: boolean },
): Promise<PageResponse<PharmacyModeration>> {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('size', String(size));
  // Always sent: the backend treats ALL as "no status filter".
  params.set('status', status);
  if (options?.active !== undefined) params.set('active', String(options.active));
  if (options?.deleted !== undefined) params.set('deleted', String(options.deleted));
  return apiGet<PageResponse<PharmacyModeration>>(`/admin/pharmacies?${params.toString()}`);
}

export function fetchModerationPharmacy(id: string): Promise<PharmacyModeration> {
  return apiGet<PharmacyModeration>(`/admin/pharmacies/${id}`);
}

export function approvePharmacy(id: string): Promise<PharmacyModeration> {
  return apiPost<PharmacyModeration>(`/admin/pharmacies/${id}/approve`);
}

export function rejectPharmacy(id: string, reason: string): Promise<PharmacyModeration> {
  return apiPost<PharmacyModeration>(`/admin/pharmacies/${id}/reject`, { reason });
}

export function activatePharmacy(id: string): Promise<PharmacyModeration> {
  return apiPost<PharmacyModeration>(`/admin/pharmacies/${id}/activate`);
}

export function deactivatePharmacy(id: string): Promise<PharmacyModeration> {
  return apiPost<PharmacyModeration>(`/admin/pharmacies/${id}/deactivate`);
}

export function softDeletePharmacy(id: string): Promise<void> {
  return apiDelete<void>(`/admin/pharmacies/${id}`);
}

export function restorePharmacy(id: string): Promise<PharmacyModeration> {
  return apiPost<PharmacyModeration>(`/admin/pharmacies/${id}/restore`);
}
