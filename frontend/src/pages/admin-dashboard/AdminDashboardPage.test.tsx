import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminAnalyticsResponse, AdminDashboardResponse } from '@/entities/dashboard';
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

const ANALYTICS: AdminAnalyticsResponse = {
  range: { from: '2026-11-15', to: '2026-12-14', days: 30 },
  userRegistrations: [
    { date: '2026-12-01', count: 3 },
    { date: '2026-12-02', count: 5 },
  ],
  providerApplications: [{ date: '2026-12-01', count: 2 }],
  livestockListings: [{ date: '2026-12-01', count: 4 }],
  activity: {
    total: 6,
    byAction: [
      { action: 'APPROVE', count: 4 },
      { action: 'BLOCK_USER', count: 2 },
    ],
    series: [{ date: '2026-12-01', count: 6 }],
  },
};

let dashboardResponse: AdminDashboardResponse | Error = DASHBOARD;

beforeEach(() => {
  apiGet.mockReset();
  dashboardResponse = DASHBOARD;
  apiGet.mockImplementation((path: string) => {
    if (path.includes('/admin/dashboard/analytics')) {
      return Promise.resolve(ANALYTICS);
    }
    if (dashboardResponse instanceof Error) {
      return Promise.reject(dashboardResponse);
    }
    return Promise.resolve(dashboardResponse);
  });
});

describe('AdminDashboardPage', () => {
  it('renders real current-state statistics from the admin dashboard API', async () => {
    renderWithProviders(<AdminDashboardPage />, { route: '/admin' });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Xush kelibsiz!' }),
    ).toBeInTheDocument();
    expect(apiGet).toHaveBeenCalledWith('/admin/dashboard');

    const kpis = screen.getByRole('region', { name: "Asosiy ko'rsatkichlar" });
    expect(within(kpis).getByText('Jami foydalanuvchilar')).toBeInTheDocument();
    expect(within(kpis).getByText('27')).toBeInTheDocument();
    expect(within(kpis).getByText('Faol foydalanuvchilar')).toBeInTheDocument();
    expect(within(kpis).getByText('24')).toBeInTheDocument();
    expect(within(kpis).getByText('Bloklangan')).toBeInTheDocument();
    expect(within(kpis).getAllByText('3').length).toBeGreaterThanOrEqual(1);
  });

  it('maps analytics series into the user-growth and moderation charts', async () => {
    renderWithProviders(<AdminDashboardPage />, { route: '/admin' });

    expect(await screen.findByText("Foydalanuvchilar o'sishi")).toBeInTheDocument();
    const moderation = screen.getByRole('region', { name: 'Moderatsiya holati' });
    expect(within(moderation).getAllByText('Veterinary').length).toBeGreaterThanOrEqual(1);
    expect(
      within(moderation).getAllByText('Provider applications').length,
    ).toBeGreaterThanOrEqual(1);

    // The line chart exposes values to assistive tech through its data list.
    expect(screen.getAllByText('01.12: 3').length).toBeGreaterThanOrEqual(1);
  });

  it('renders recent moderation activity made by real admins', async () => {
    renderWithProviders(<AdminDashboardPage />, { route: '/admin' });

    expect(await screen.findByText("So'nggi moderatsiya harakatlari")).toBeInTheDocument();
    expect(screen.getByText('Veterinar profili')).toBeInTheDocument();
    expect(screen.getByText('approve')).toBeInTheDocument();
  });

  it('shows an empty state when no moderation action has been recorded', async () => {
    dashboardResponse = {
      ...DASHBOARD,
      recentActivity: { limit: 10, actions: [] },
    };
    renderWithProviders(<AdminDashboardPage />, { route: '/admin' });

    expect(
      await screen.findByText("Hozircha moderatsiya harakatlari yo'q."),
    ).toBeInTheDocument();
    // The recent-activity table (with its Moderator column) is gone; chart
    // data tables are screen-reader only and unrelated to this empty state.
    expect(screen.queryByText('Moderator')).not.toBeInTheDocument();
  });

  it('shows an empty chart state when the analytics range has no rows', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path.includes('/admin/dashboard/analytics')) {
        return Promise.resolve({
          ...ANALYTICS,
          userRegistrations: [],
        });
      }
      return Promise.resolve(DASHBOARD);
    });
    renderWithProviders(<AdminDashboardPage />, { route: '/admin' });

    const growth = await screen.findByRole('region', { name: "Foydalanuvchilar o'sishi" });
    expect(
      await within(growth).findByText("Bu davr uchun ma'lumot topilmadi."),
    ).toBeInTheDocument();
  });

  it('shows an error state and retries the dashboard query', async () => {
    dashboardResponse = new Error('dashboard unavailable');
    renderWithProviders(<AdminDashboardPage />, { route: '/admin' });

    expect(
      await screen.findByText(/Ma'lumotlarni yuklashda xatolik/, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('dashboard unavailable')).toBeInTheDocument();

    dashboardResponse = DASHBOARD;
    fireEvent.click(screen.getByRole('button', { name: /Qayta urinib ko'rish/ }));

    expect(await screen.findByText('27')).toBeInTheDocument();
  });

  it('re-queries the analytics endpoint with a bounded preset range', async () => {
    renderWithProviders(<AdminDashboardPage />, { route: '/admin' });
    await screen.findByText('27');

    apiGet.mockClear();
    fireEvent.click(screen.getByRole('button', { name: '7 kun' }));

    await waitFor(() =>
      expect(apiGet).toHaveBeenCalledWith(
        expect.stringContaining('/admin/dashboard/analytics?from='),
      ),
    );
    const path = apiGet.mock.calls.at(-1)?.[0] as string;
    const params = new URL(path, 'http://localhost').searchParams;
    const from = params.get('from')!;
    const to = params.get('to')!;
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
    expect(days).toBe(7);
  });

  it('links to the implemented settings page from quick navigation', async () => {
    renderWithProviders(<AdminDashboardPage />, { route: '/admin' });

    await screen.findByText('27');
    expect(screen.getByRole('link', { name: /Sozlamalar/ })).toHaveAttribute(
      'href',
      '/admin/settings',
    );
  });
});
