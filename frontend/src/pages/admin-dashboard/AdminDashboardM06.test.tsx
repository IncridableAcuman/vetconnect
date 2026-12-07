import { screen, within } from '@testing-library/react';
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

/**
 * M06.1: the new required dashboard fields (users.active, livestock.approved,
 * livestock.sold) must render from the API, and the loading skeleton must show
 * while the request is pending. Kept separate from AdminDashboardPage.test.tsx
 * (parallel-session file) to avoid collisions.
 */
const DASHBOARD: AdminDashboardResponse = {
  users: { total: 31, active: 17, userRole: 20, providerRole: 5, adminRole: 2, blocked: 4 },
  veterinary: { total: 10, pending: 3, approved: 6, rejected: 1 },
  pharmacy: { total: 12, pending: 2, approved: 9, rejected: 1 },
  livestock: { total: 40, pendingModeration: 8, approved: 21, sold: 13, active: 30, rejected: 5 },
  providerApplications: { total: 14, pending: 4, approved: 9, rejected: 1 },
  recentActivity: { limit: 10, actions: [] },
};

beforeEach(() => {
  apiGet.mockReset();
  apiGet.mockResolvedValue(DASHBOARD);
});

describe('AdminDashboardPage M06.1 statistics', () => {
  it('renders active users and livestock approved/sold from the API', async () => {
    renderWithProviders(<AdminDashboardPage />, { route: '/admin' });

    expect(await screen.findByText('Faol foydalanuvchilar')).toBeInTheDocument();
    const users = screen.getByRole('region', { name: 'Foydalanuvchilar statistikasi' });
    expect(within(users).getByText('17')).toBeInTheDocument();
    expect(within(users).getByText('31')).toBeInTheDocument();

    const moderation = screen.getByRole('region', { name: 'Moderatsiya statistikasi' });
    expect(within(moderation).getAllByText('Tasdiqlangan').length).toBeGreaterThanOrEqual(2);
    expect(within(moderation).getByText('Sotildi')).toBeInTheDocument();
    expect(within(moderation).getByText('21')).toBeInTheDocument();
    // sold uses a unique fixture value (13) so label->value binding is proven.
    expect(within(moderation).getByText('13')).toBeInTheDocument();
  });

  it('shows the loading skeleton while the dashboard request is pending', async () => {
    apiGet.mockReturnValue(new Promise(() => {}));
    const { container } = renderWithProviders(<AdminDashboardPage />, { route: '/admin' });

    expect(apiGet).toHaveBeenCalledWith('/admin/dashboard');
    expect(screen.queryByText('Faol foydalanuvchilar')).not.toBeInTheDocument();
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
  });
});
