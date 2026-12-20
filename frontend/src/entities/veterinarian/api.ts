import { apiDelete, apiGet, apiPost, apiPut } from '@/shared/api/apiClient';
import type { PageResponse } from '@/shared/types/api';
import type {
  ApprovalStatus,
  Veterinarian,
  VeterinarianFilters,
  VeterinaryModerationProfile,
  VeterinaryProfile,
  VeterinaryProfileInput,
} from './model';

export const veterinarianQueryKeys = {
  all: ['veterinarians'] as const,
  lists: () => [...veterinarianQueryKeys.all, 'list'] as const,
  list: (filters: VeterinarianFilters, page: number, size: number, sort?: string) =>
    [...veterinarianQueryKeys.lists(), { filters, page, size, sort }] as const,
  details: () => [...veterinarianQueryKeys.all, 'detail'] as const,
  detail: (id: string) => [...veterinarianQueryKeys.details(), id] as const,
  myProfile: ['veterinarians', 'me'] as const,
  moderation: (
    status: ApprovalStatus | 'ALL',
    page: number,
    size: number,
    active?: boolean,
    deleted?: boolean,
  ) => ['veterinarians', 'moderation', { status, page, size, active, deleted }] as const,
  moderationDetail: (id: string) => ['veterinarians', 'moderation', 'detail', id] as const,
};

function toSearchParams(
  filters: VeterinarianFilters,
  page: number,
  size: number,
  sort?: string,
): string {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('size', String(size));
  if (filters.name?.trim()) params.set('name', filters.name.trim());
  if (filters.specialization?.trim()) params.set('specialization', filters.specialization.trim());
  if (filters.regionId) params.set('regionId', filters.regionId);
  if (filters.districtId) params.set('districtId', filters.districtId);
  if (filters.minExperience !== undefined && filters.minExperience !== null) {
    params.set('minExperience', String(filters.minExperience));
  }
  if (sort) params.set('sort', sort);
  return params.toString();
}

// ---------------- Public directory ----------------

export function fetchVeterinarians(
  filters: VeterinarianFilters,
  page: number,
  size: number,
  sort?: string,
): Promise<PageResponse<Veterinarian>> {
  return apiGet<PageResponse<Veterinarian>>(
    `/veterinarians?${toSearchParams(filters, page, size, sort)}`,
  );
}

export function fetchVeterinarian(id: string): Promise<Veterinarian> {
  return apiGet<Veterinarian>(`/veterinarians/${id}`);
}

// ---------------- Provider ----------------

export function fetchMyVeterinaryProfile(): Promise<VeterinaryProfile> {
  return apiGet<VeterinaryProfile>('/provider/veterinary-profile/me');
}

export function createMyVeterinaryProfile(
  input: VeterinaryProfileInput,
): Promise<VeterinaryProfile> {
  return apiPost<VeterinaryProfile>('/provider/veterinary-profile', input);
}

export function updateMyVeterinaryProfile(
  input: VeterinaryProfileInput,
): Promise<VeterinaryProfile> {
  return apiPut<VeterinaryProfile>('/provider/veterinary-profile/me', input);
}

export function resubmitMyVeterinaryProfile(): Promise<VeterinaryProfile> {
  return apiPost<VeterinaryProfile>('/provider/veterinary-profile/me/resubmit');
}

export function activateMyVeterinaryProfile(): Promise<VeterinaryProfile> {
  return apiPost<VeterinaryProfile>('/provider/veterinary-profile/me/activate');
}

export function deactivateMyVeterinaryProfile(): Promise<VeterinaryProfile> {
  return apiPost<VeterinaryProfile>('/provider/veterinary-profile/me/deactivate');
}

// ---------------- Admin moderation ----------------

export function fetchModerationVeterinarians(
  status: ApprovalStatus | 'ALL',
  page: number,
  size: number,
  options?: { active?: boolean; deleted?: boolean },
): Promise<PageResponse<VeterinaryModerationProfile>> {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('size', String(size));
  // Always send the status: the backend defaults an absent status to PENDING,
  // so omitting it for 'ALL' would silently show only pending profiles.
  params.set('status', status);
  if (options?.active !== undefined) params.set('active', String(options.active));
  if (options?.deleted !== undefined) params.set('deleted', String(options.deleted));
  return apiGet<PageResponse<VeterinaryModerationProfile>>(
    `/admin/veterinarians?${params.toString()}`,
  );
}

export function fetchModerationVeterinarian(id: string): Promise<VeterinaryModerationProfile> {
  return apiGet<VeterinaryModerationProfile>(`/admin/veterinarians/${id}`);
}

export function approveVeterinarian(id: string): Promise<VeterinaryModerationProfile> {
  return apiPost<VeterinaryModerationProfile>(`/admin/veterinarians/${id}/approve`);
}

export function rejectVeterinarian(id: string, reason: string): Promise<VeterinaryModerationProfile> {
  return apiPost<VeterinaryModerationProfile>(`/admin/veterinarians/${id}/reject`, { reason });
}

export function activateVeterinarian(id: string): Promise<VeterinaryModerationProfile> {
  return apiPost<VeterinaryModerationProfile>(`/admin/veterinarians/${id}/activate`);
}

export function deactivateVeterinarian(id: string): Promise<VeterinaryModerationProfile> {
  return apiPost<VeterinaryModerationProfile>(`/admin/veterinarians/${id}/deactivate`);
}

export function softDeleteVeterinarian(id: string): Promise<void> {
  return apiDelete<void>(`/admin/veterinarians/${id}`);
}

export function restoreVeterinarian(id: string): Promise<VeterinaryModerationProfile> {
  return apiPost<VeterinaryModerationProfile>(`/admin/veterinarians/${id}/restore`);
}
