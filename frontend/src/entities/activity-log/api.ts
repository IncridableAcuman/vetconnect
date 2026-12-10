import { apiGet } from '@/shared/api/apiClient';
import type { PageResponse } from '@/shared/types/api';
import type {
  ActivityLogEntry,
  ActivityLogFilters,
  ActivityLogSort,
} from './model';
import { DEFAULT_ACTIVITY_LOG_SORT } from './model';

export const activityLogQueryKeys = {
  all: ['activity-log'] as const,
  lists: () => [...activityLogQueryKeys.all, 'list'] as const,
  list: (filters: ActivityLogFilters, page: number, size: number, sort: ActivityLogSort) =>
    [...activityLogQueryKeys.lists(), { filters, page, size, sort }] as const,
};

function toSearchParams(
  filters: ActivityLogFilters,
  page: number,
  size: number,
  sort: ActivityLogSort,
): string {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('size', String(size));
  params.set('sort', sort);
  if (filters.actorId?.trim()) params.set('actorId', filters.actorId.trim());
  if (filters.action && filters.action !== 'ALL') params.set('action', filters.action);
  if (filters.targetType && filters.targetType !== 'ALL') {
    params.set('targetType', filters.targetType);
  }
  if (filters.targetId?.trim()) params.set('targetId', filters.targetId.trim());
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  return params.toString();
}

export function fetchActivityLog(
  filters: ActivityLogFilters,
  page: number,
  size: number,
  sort: ActivityLogSort = DEFAULT_ACTIVITY_LOG_SORT,
): Promise<PageResponse<ActivityLogEntry>> {
  return apiGet<PageResponse<ActivityLogEntry>>(
    `/admin/activity-log?${toSearchParams(filters, page, size, sort)}`,
  );
}
