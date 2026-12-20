import { describe, expect, it, vi } from 'vitest';
import {
  fetchNotifications,
  fetchUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  notificationQueryKeys,
} from './api';

const apiGet = vi.fn();
const apiPost = vi.fn();

vi.mock('@/shared/api/apiClient', () => ({
  apiGet: (...args: unknown[]) => apiGet(...args),
  apiPost: (...args: unknown[]) => apiPost(...args),
}));

const page = { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, hasNext: false, hasPrevious: false };

describe('notification entity api', () => {
  it('fetches paginated notifications through the real endpoint', async () => {
    apiGet.mockResolvedValue(page);

    await expect(fetchNotifications(2, 10)).resolves.toEqual(page);
    expect(apiGet).toHaveBeenCalledWith('/notifications?page=2&size=10');
  });

  it('fetches the unread count', async () => {
    apiGet.mockResolvedValue({ unreadCount: 4 });

    await expect(fetchUnreadNotificationCount()).resolves.toEqual({ unreadCount: 4 });
    expect(apiGet).toHaveBeenCalledWith('/notifications/unread-count');
  });

  it('marks one notification and all notifications as read with POST', async () => {
    apiPost.mockResolvedValueOnce(undefined);
    apiPost.mockResolvedValueOnce({ updated: 3 });

    await markNotificationRead(42);
    await markAllNotificationsRead();

    expect(apiPost).toHaveBeenNthCalledWith(1, '/notifications/42/read');
    expect(apiPost).toHaveBeenNthCalledWith(2, '/notifications/read-all');
  });

  it('builds stable query keys', () => {
    expect(notificationQueryKeys.all).toEqual(['notifications']);
    expect(notificationQueryKeys.list(0, 5)).toEqual([
      'notifications',
      'list',
      { page: 0, size: 5 },
    ]);
    expect(notificationQueryKeys.unreadCount).toEqual(['notifications', 'unread-count']);
  });
});
