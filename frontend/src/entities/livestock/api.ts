import { apiDelete, apiGet, apiPatch, apiPost, apiPostForm, apiPut } from '@/shared/api/apiClient';
import type { PageResponse } from '@/shared/types/api';
import type {
  Livestock,
  LivestockApprovalStatus,
  LivestockFilters,
  LivestockInput,
  LivestockListingStatus,
  LivestockModeration,
  LivestockOwner,
  LivestockOwnerStats,
  LivestockPhoto,
} from './model';

export const livestockQueryKeys = {
  all: ['livestock'] as const,
  lists: () => [...livestockQueryKeys.all, 'list'] as const,
  list: (filters: LivestockFilters, page: number, size: number, sort?: string) =>
    [...livestockQueryKeys.lists(), { filters, page, size, sort }] as const,
  details: () => [...livestockQueryKeys.all, 'detail'] as const,
  detail: (id: string) => [...livestockQueryKeys.details(), id] as const,
  myListings: ['livestock', 'me'] as const,
  myListing: (id: string) => ['livestock', 'me', id] as const,
  moderation: (status: LivestockApprovalStatus | 'ALL', page: number, size: number, deleted?: boolean) =>
    ['livestock', 'moderation', { status, page, size, deleted }] as const,
  moderationDetail: (id: string) => ['livestock', 'moderation', 'detail', id] as const,
};

function toSearchParams(filters: LivestockFilters, page: number, size: number, sort?: string): string {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('size', String(size));
  if (filters.name?.trim()) params.set('name', filters.name.trim());
  if (filters.livestockType) params.set('livestockType', filters.livestockType);
  if (filters.breed?.trim()) params.set('breed', filters.breed.trim());
  if (filters.gender) params.set('gender', filters.gender);
  if (filters.minAgeMonths !== undefined) params.set('minAgeMonths', String(filters.minAgeMonths));
  if (filters.maxAgeMonths !== undefined) params.set('maxAgeMonths', String(filters.maxAgeMonths));
  if (filters.minPrice !== undefined) params.set('minPrice', String(filters.minPrice));
  if (filters.maxPrice !== undefined) params.set('maxPrice', String(filters.maxPrice));
  if (filters.regionId) params.set('regionId', filters.regionId);
  if (filters.districtId) params.set('districtId', filters.districtId);
  if (sort) params.set('sort', sort);
  return params.toString();
}

// Public
export function fetchLivestock(filters: LivestockFilters, page: number, size: number, sort?: string): Promise<PageResponse<Livestock>> {
  return apiGet<PageResponse<Livestock>>(`/livestock?${toSearchParams(filters, page, size, sort)}`);
}
export function fetchLivestockDetail(id: string): Promise<Livestock> {
  return apiGet<Livestock>(`/livestock/${id}`);
}

// Owner
export function fetchMyLivestock(page = 0, size = 12): Promise<PageResponse<LivestockOwner>> {
  return apiGet<PageResponse<LivestockOwner>>(`/my/livestock?page=${page}&size=${size}`);
}
export function fetchMyLivestockStats(): Promise<LivestockOwnerStats> {
  return apiGet<LivestockOwnerStats>('/my/livestock/stats');
}
export function fetchMyLivestockDetail(id: string): Promise<LivestockOwner> {
  return apiGet<LivestockOwner>(`/my/livestock/${id}`);
}
export function createLivestock(input: LivestockInput): Promise<LivestockOwner> {
  return apiPost<LivestockOwner>('/my/livestock', input);
}
export function updateLivestock(id: string, input: LivestockInput): Promise<LivestockOwner> {
  return apiPut<LivestockOwner>(`/my/livestock/${id}`, input);
}
export function updateLivestockStatus(id: string, listingStatus: LivestockListingStatus): Promise<LivestockOwner> {
  return apiPatch<LivestockOwner>(`/my/livestock/${id}/status`, { listingStatus });
}
export function resubmitLivestock(id: string): Promise<LivestockOwner> {
  return apiPost<LivestockOwner>(`/my/livestock/${id}/resubmit`);
}
/** Soft-deletes the listing; it disappears from public, owner and admin views. */
export function deleteLivestock(id: string): Promise<void> {
  return apiDelete(`/my/livestock/${id}`);
}

// Photos
export function uploadLivestockPhoto(id: string, file: File): Promise<LivestockPhoto> {
  const form = new FormData();
  form.append('file', file);
  return apiPostForm<LivestockPhoto>(`/my/livestock/${id}/photos`, form);
}
export function removeLivestockPhoto(id: string, photoId: string): Promise<void> {
  return apiDelete(`/my/livestock/${id}/photos/${photoId}`);
}
export function reorderLivestockPhotos(id: string, orderedPhotoIds: string[]): Promise<LivestockPhoto[]> {
  return apiPut<LivestockPhoto[]>(`/my/livestock/${id}/photos/reorder`, { orderedPhotoIds });
}
export function setPrimaryLivestockPhoto(id: string, photoId: string): Promise<LivestockPhoto> {
  return apiPost<LivestockPhoto>(`/my/livestock/${id}/photos/${photoId}/primary`);
}

// Admin
export function fetchModerationLivestock(status: LivestockApprovalStatus | 'ALL', page: number, size: number, deleted?: boolean): Promise<PageResponse<LivestockModeration>> {
  const params = new URLSearchParams();
  params.set('page', String(page)); params.set('size', String(size)); params.set('status', status);
  if (deleted !== undefined) params.set('deleted', String(deleted));
  return apiGet<PageResponse<LivestockModeration>>(`/admin/livestock?${params.toString()}`);
}
export function fetchModerationLivestockDetail(id: string): Promise<LivestockModeration> {
  return apiGet<LivestockModeration>(`/admin/livestock/${id}`);
}
export function approveLivestock(id: string): Promise<LivestockModeration> {
  return apiPost<LivestockModeration>(`/admin/livestock/${id}/approve`);
}
export function rejectLivestock(id: string, reason: string): Promise<LivestockModeration> {
  return apiPost<LivestockModeration>(`/admin/livestock/${id}/reject`, { reason });
}
export function activateAdminLivestock(id: string): Promise<LivestockModeration> {
  return apiPost<LivestockModeration>(`/admin/livestock/${id}/activate`);
}
export function deactivateAdminLivestock(id: string): Promise<LivestockModeration> {
  return apiPost<LivestockModeration>(`/admin/livestock/${id}/deactivate`);
}
export function deleteAdminLivestock(id: string): Promise<void> {
  return apiDelete(`/admin/livestock/${id}`);
}
export function restoreAdminLivestock(id: string): Promise<LivestockModeration> {
  return apiPost<LivestockModeration>(`/admin/livestock/${id}/restore`);
}
