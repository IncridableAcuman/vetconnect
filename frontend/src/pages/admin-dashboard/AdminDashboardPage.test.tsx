import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminDashboardResponse } from '@/entities/dashboard';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { AdminDashboardPage } from './AdminDashboardPage';

const apiGet = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>(
    '@/shared/api/apiClient',
  );
  return {
    ...actual,
    apiGet: (...args: unknown[]) => apiGet(...args),
  };
});

const ACTIVITY: AdminDashboardResponse['recentActivity']['actions'] = [
  {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    targetType: 'VETERINARIAN_PROFILE',
    targetId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    actionType: 'APPROVE',
    reason: null,
    moderatorId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
    createdAt: '2026-12-06T10:15:00Z',
  },
];

const DASHBOARD: AdminDashboardResponse = {
  users: { total: 27, active: 24, userRole: 12, providerRole: 11, adminRole: 2, blocked: 3 },
  veterinary: { total: 10, pending: 3, approved: 6, rejected: 1 },
  pharmacy: { total: 12, pending: 2, approved: 9, rejected: 1 },
  livestock: { total: 35, pendingModeration: 6, approved: 20, sold: 4, active: 26, rejected: 3 },
  providerApplications: { total: 14, pending: 4, approved: 9, rejected: 1 },
  recentActivity: { limit: 10, actions: ACTIVITY },
};

beforeEach(() => {
  apiGet.mockReset();
  apiGet.mockResolvedValue(DASHBOARD);
});

describe('AdminDashboardPage', () => {
  it('renders real statistics from the admin dashboard API', async () => {
    renderWithProviders(<AdminDashboardPage />, { route: '/admin' });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Xush kelibsiz!' }),
    ).toBeInTheDocument();
    expect(apiGet).toHaveBeenCalledWith('/admin/dashboard');

    const users = screen.getByRole('region', { name: 'Foydalanuvchilar statistikasi' });
    expect(await within(users).findByText('27')).toBeInTheDocument();
    expect(within(users).getByText('12')).toBeInTheDocument();
    expect(within(users).getByText('11')).toBeInTheDocument();
    expect(within(users).getByText('3')).toBeInTheDocument();

    const veterinary = screen.getByRole('region', { name: 'Moderatsiya statistikasi' });
    expect(within(veterinary).getByText('Veterinary')).toBeInTheDocument();
    expect(within(veterinary).getByText('Provayder arizalari')).toBeInTheDocument();
  });

  it('renders recent moderation activity made by real admins', async () => {
    renderWithProviders(<AdminDashboardPage />, { route: '/admin' });

    expect(
      await screen.findByText("So'nggi moderatsiya harakatlari"),
    ).toBeInTheDocument();
    expect(screen.getByText('Veterinar profili')).toBeInTheDocument();
    expect(screen.getByText('approve')).toBeInTheDocument();
  });

  it('shows an empty state when no moderation action has been recorded', async () => {
    apiGet.mockResolvedValue({
      ...DASHBOARD,
      recentActivity: { limit: 10, actions: [] },
    });
    renderWithProviders(<AdminDashboardPage />, { route: '/admin' });

    expect(
      await screen.findByText("Hozircha moderatsiya harakatlari yo'q."),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows an error state and retries the dashboard query', async () => {
    apiGet.mockRejectedValue(new Error('dashboard unavailable'));
    renderWithProviders(<AdminDashboardPage />, { route: '/admin' });

    expect(
      await screen.findByText(/Ma'lumotlarni yuklashda xatolik/, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('dashboard unavailable')).toBeInTheDocument();

    apiGet.mockResolvedValue(DASHBOARD);
    fireEvent.click(screen.getByRole('button', { name: /Qayta urinib ko'rish/ }));

    expect(await screen.findByText('27')).toBeInTheDocument();
  });

  it('does not link to the unimplemented settings page', async () => {
    renderWithProviders(<AdminDashboardPage />, { route: '/admin' });

    await screen.findByText('27');
    expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
  });
});
