import { apiGet, apiPatch, apiPost } from '@/shared/api/apiClient';
import type { PageResponse } from '@/shared/types/api';
import type { RoleName } from '@/shared/types/auth';
import type {
  AdminModerationActionResponse,
  AdminUserDetail,
  AdminUsersFilters,
  AdminUsersSort,
  AdminUserSummary,
  CreateAdminUserInput,
  PasswordResetInitiation,
} from './model';
import { DEFAULT_ADMIN_USERS_SORT } from './model';

export const adminUserQueryKeys = {
  all: ['admin-users'] as const,
  lists: () => [...adminUserQueryKeys.all, 'list'] as const,
  list: (filters: AdminUsersFilters, page: number, size: number, sort: AdminUsersSort) =>
    [...adminUserQueryKeys.lists(), { filters, page, size, sort }] as const,
  details: () => [...adminUserQueryKeys.all, 'detail'] as const,
  detail: (id: string) => [...adminUserQueryKeys.details(), id] as const,
};

function toSearchParams(
  filters: AdminUsersFilters,
  page: number,
  size: number,
  sort: AdminUsersSort,
): string {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('size', String(size));
  params.set('sort', sort);
  if (filters.query?.trim()) params.set('q', filters.query.trim());
  if (filters.role && filters.role !== 'ALL') params.set('role', filters.role);
  if (filters.status && filters.status !== 'ALL') params.set('status', filters.status);
  return params.toString();
}

export function fetchAdminUsers(
  filters: AdminUsersFilters,
  page: number,
  size: number,
  sort: AdminUsersSort = DEFAULT_ADMIN_USERS_SORT,
): Promise<PageResponse<AdminUserSummary>> {
  return apiGet<PageResponse<AdminUserSummary>>(
    `/admin/users?${toSearchParams(filters, page, size, sort)}`,
  );
}

export function fetchAdminUser(id: string): Promise<AdminUserDetail> {
  return apiGet<AdminUserDetail>(`/admin/users/${id}`);
}

export function blockAdminUser(
  id: string,
  reason: string,
): Promise<AdminModerationActionResponse> {
  return apiPost<AdminModerationActionResponse>(`/admin/users/${id}/block`, { reason });
}

export function unblockAdminUser(
  id: string,
  reason?: string,
): Promise<AdminModerationActionResponse> {
  const trimmed = reason?.trim();
  return apiPost<AdminModerationActionResponse>(
    `/admin/users/${id}/unblock`,
    trimmed ? { reason: trimmed } : {},
  );
}

export function createAdminUser(input: CreateAdminUserInput): Promise<AdminUserDetail> {
  return apiPost<AdminUserDetail>('/admin/users', input);
}

export function updateAdminUserRoles(
  id: string,
  roles: RoleName[],
): Promise<AdminUserDetail> {
  return apiPatch<AdminUserDetail>(`/admin/users/${id}/roles`, { roles });
}

export function initiateAdminUserPasswordReset(id: string): Promise<PasswordResetInitiation> {
  return apiPost<PasswordResetInitiation>(`/admin/users/${id}/password-reset`, {});
}
