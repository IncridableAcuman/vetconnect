import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/shared/i18n';
import { NotificationBell } from './NotificationBell';

const fetchUnread = vi.fn();
const fetchList = vi.fn();
const markRead = vi.fn();
const markAll = vi.fn();

vi.mock('@/entities/notification', () => ({
  fetchUnreadNotificationCount: () => fetchUnread(),
  fetchNotifications: (page: number, size: number) => fetchList(page, size),
  markNotificationRead: (id: number) => markRead(id),
  markAllNotificationsRead: () => markAll(),
  notificationQueryKeys: {
    all: ['notifications'],
    list: (page: number, size: number) => ['notifications', 'list', { page, size }],
    unreadCount: ['notifications', 'unread-count'],
  },
}));

const item = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  type: 'PASSWORD_CHANGED',
  category: 'SECURITY',
  title: 'Password changed',
  message: 'Your password was changed successfully.',
  relatedEntityType: 'USER',
  relatedEntityId: 'u-1',
  actionUrl: null,
  isRead: false,
  readAt: null,
  createdAt: '2026-12-20T09:00:00Z',
  ...overrides,
});

const page = (items: unknown[]) => ({
  items,
  page: 0,
  size: 5,
  totalElements: items.length,
  totalPages: items.length > 0 ? 1 : 0,
  hasNext: false,
  hasPrevious: false,
});

function renderBell() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <MemoryRouter>
          <NotificationBell />
        </MemoryRouter>
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  fetchUnread.mockResolvedValue({ unreadCount: 3 });
  fetchList.mockResolvedValue(page([item()]));
  markRead.mockResolvedValue(undefined);
  markAll.mockResolvedValue({ updated: 3 });
});

afterEach(() => {
  window.localStorage.clear();
});

describe('NotificationBell', () => {
  it('shows the unread badge and opens the dropdown with real list data', async () => {
    renderBell();

    const bell = await screen.findByRole('button', { name: 'Bildirishnomalar (3)' });
    expect(screen.getByTestId('notification-badge')).toHaveTextContent('3');
    expect(fetchList).not.toHaveBeenCalled();

    fireEvent.click(bell);

    expect(await screen.findByText('Parol o‘zgartirildi')).toBeInTheDocument();
    expect(screen.getByText('Your password was changed successfully.')).toBeInTheDocument();
    expect(fetchList).toHaveBeenCalledWith(0, 5);
  });

  it('shows a loading state while the dropdown list is pending', async () => {
    let resolveList: (value: unknown) => void = () => {};
    fetchList.mockReturnValue(new Promise((resolve) => {
      resolveList = resolve;
    }));
    renderBell();

    fireEvent.click(await screen.findByRole('button', { name: 'Bildirishnomalar (3)' }));

    expect(screen.getByRole('status')).toHaveTextContent('Bildirishnomalar yuklanmoqda');
    resolveList(page([]));
    expect(await screen.findByText('Bildirishnomalar yo‘q')).toBeInTheDocument();
  });

  it('shows the empty state when there are no notifications', async () => {
    fetchUnread.mockResolvedValue({ unreadCount: 0 });
    fetchList.mockResolvedValue(page([]));
    renderBell();

    fireEvent.click(await screen.findByRole('button', { name: 'Bildirishnomalar' }));

    expect(await screen.findByText('Bildirishnomalar yo‘q')).toBeInTheDocument();
    expect(screen.queryByTestId('notification-badge')).not.toBeInTheDocument();
  });

  it('shows an error state with retry', async () => {
    fetchList.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(page([item()]));
    renderBell();

    fireEvent.click(await screen.findByRole('button', { name: 'Bildirishnomalar (3)' }));

    expect(await screen.findByText('Bildirishnomalarni yuklab bo‘lmadi')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));

    await waitFor(() => expect(fetchList).toHaveBeenCalledTimes(2));
  });

  it('marks one notification as read', async () => {
    renderBell();

    fireEvent.click(await screen.findByRole('button', { name: 'Bildirishnomalar (3)' }));
    fireEvent.click(await screen.findByRole('button', { name: /O‘qilgan deb belgilash/ }));

    await waitFor(() => expect(markRead).toHaveBeenCalledWith(1));
  });

  it('marks all notifications as read', async () => {
    renderBell();

    fireEvent.click(await screen.findByRole('button', { name: 'Bildirishnomalar (3)' }));
    fireEvent.click(await screen.findByRole('button', { name: /Barchasini o‘qilgan deb belgilash/ }));

    await waitFor(() => expect(markAll).toHaveBeenCalledTimes(1));
  });

  it('translates the bell into Russian and English', async () => {
    window.localStorage.setItem('vetconnect:language', 'ru');
    const { unmount } = renderBell();
    expect(await screen.findByRole('button', { name: 'Уведомления (3)' })).toBeInTheDocument();
    unmount();

    window.localStorage.setItem('vetconnect:language', 'en');
    renderBell();
    expect(await screen.findByRole('button', { name: 'Notifications (3)' })).toBeInTheDocument();
  });
});
