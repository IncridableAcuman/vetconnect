import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/shared/i18n';
import { NotificationsPage } from './NotificationsPage';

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

const item = (id: number, isRead = false, type = 'LIVESTOCK_APPROVED') => ({
  id,
  type,
  category: 'MODERATION',
  title: 'Server title',
  message: `Message ${id}`,
  relatedEntityType: 'LIVESTOCK_LISTING',
  relatedEntityId: String(id),
  actionUrl: `/profile/listings/${id}`,
  isRead,
  readAt: isRead ? '2026-12-20T09:00:00Z' : null,
  createdAt: '2026-12-20T08:00:00Z',
});

const page = (items: unknown[], totalPages = 1, pageNumber = 0) => ({
  items,
  page: pageNumber,
  size: 10,
  totalElements: items.length,
  totalPages,
  hasNext: pageNumber + 1 < totalPages,
  hasPrevious: pageNumber > 0,
});

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <MemoryRouter initialEntries={['/profile/notifications']}>
          <NotificationsPage />
        </MemoryRouter>
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  fetchUnread.mockResolvedValue({ unreadCount: 1 });
  fetchList.mockResolvedValue(page([item(1)]));
  markRead.mockResolvedValue(undefined);
  markAll.mockResolvedValue({ updated: 1 });
});

afterEach(() => {
  window.localStorage.clear();
});

describe('NotificationsPage', () => {
  it('renders the history from the API with localized type titles', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Bildirishnomalar tarixi' })).toBeInTheDocument();
    expect(await screen.findByText('E’lon tasdiqlandi')).toBeInTheDocument();
    expect(screen.getByText('Message 1')).toBeInTheDocument();
    expect(fetchList).toHaveBeenCalledWith(0, 10);
  });

  it('shows a loading state before data arrives', () => {
    fetchList.mockReturnValue(new Promise(() => {}));
    renderPage();

    expect(screen.getByRole('status')).toHaveTextContent('Bildirishnomalar yuklanmoqda');
  });

  it('shows an empty state', async () => {
    fetchList.mockResolvedValue(page([]));
    renderPage();

    expect(await screen.findByText('Bildirishnomalar yo‘q')).toBeInTheDocument();
  });

  it('shows an error state and retries', async () => {
    fetchList.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(page([item(1)]));
    renderPage();

    expect(await screen.findByText('Bildirishnomalarni yuklab bo‘lmadi')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));

    expect(await screen.findByText('Message 1')).toBeInTheDocument();
    expect(fetchList).toHaveBeenCalledTimes(2);
  });

  it('marks one notification and all notifications as read', async () => {
    fetchList.mockResolvedValue(page([item(1), item(2, true)]));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /O‘qilgan deb belgilash/ }));
    await waitFor(() => expect(markRead).toHaveBeenCalledWith(1));

    fireEvent.click(screen.getByRole('button', { name: /Barchasini o‘qilgan deb belgilash/ }));
    await waitFor(() => expect(markAll).toHaveBeenCalledTimes(1));
  });

  it('navigates between pages', async () => {
    fetchList.mockResolvedValueOnce(page([item(1)], 2, 0));
    fetchList.mockResolvedValueOnce(page([item(2)], 2, 1));
    renderPage();

    expect(await screen.findByText('Sahifa 1 / 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keyingi' }));

    await waitFor(() => expect(fetchList).toHaveBeenCalledWith(1, 10));
    expect(await screen.findByText('Sahifa 2 / 2')).toBeInTheDocument();
    expect(await screen.findByText('Message 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keyingi' })).toBeDisabled();
  });
});
