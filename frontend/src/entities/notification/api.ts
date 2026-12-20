import { apiGet, apiPost } from '@/shared/api/apiClient';
import type { PageResponse } from '@/shared/types/api';
import type {
  NotificationItem,
  NotificationMarkAllResponse,
  NotificationUnreadCount,
} from './model';

const notificationAll = ['notifications'] as const;

export const notificationQueryKeys = {
  all: notificationAll,
  list: (page: number, size: number) =>
    [...notificationAll, 'list', { page, size }] as const,
  unreadCount: [...notificationAll, 'unread-count'] as const,
};

export function fetchNotifications(
  page = 0,
  size = 20,
): Promise<PageResponse<NotificationItem>> {
  return apiGet<PageResponse<NotificationItem>>(
    `/notifications?page=${page}&size=${size}`,
  );
}

export function fetchUnreadNotificationCount(): Promise<NotificationUnreadCount> {
  return apiGet<NotificationUnreadCount>('/notifications/unread-count');
}

/** Marks one owned notification as read. Another user's id returns 404. */
export function markNotificationRead(id: number): Promise<void> {
  return apiPost<void>(`/notifications/${id}/read`);
}

export function markAllNotificationsRead(): Promise<NotificationMarkAllResponse> {
  return apiPost<NotificationMarkAllResponse>('/notifications/read-all');
}
