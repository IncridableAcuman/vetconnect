import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminDashboardResponse } from '@/entities/dashboard';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { AdminUsersPage } from './AdminUsersPage';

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

const DASHBOARD: AdminDashboardResponse = {
  users: { total: 27, active: 24, userRole: 12, providerRole: 11, adminRole: 2, blocked: 3 },
  veterinary: { total: 10, pending: 3, approved: 6, rejected: 1 },
  pharmacy: { total: 12, pending: 2, approved: 9, rejected: 1 },
  livestock: { total: 35, pendingModeration: 6, approved: 20, sold: 4, active: 26, rejected: 3 },
  providerApplications: { total: 14, pending: 4, approved: 9, rejected: 1 },
  recentActivity: { limit: 5, actions: [] },
};

beforeEach(() => {
  apiGet.mockReset();
  apiGet.mockResolvedValue(DASHBOARD);
});

describe('AdminUsersPage', () => {
  it('renders the page header and real identity statistics', async () => {
    renderWithProviders(<AdminUsersPage />, { route: '/admin/users' });

    expect(
      screen.getByRole('heading', { level: 1, name: 'Foydalanuvchilar' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Platformada ro'yxatdan o'tgan foydalanuvchilarni boshqaring."),
    ).toBeInTheDocument();

    expect(await screen.findByText('27')).toBeInTheDocument();
    expect(apiGet).toHaveBeenCalledWith('/admin/dashboard');
  });

  it('documents the missing users endpoint instead of fabricating rows', async () => {
    renderWithProviders(<AdminUsersPage />, { route: '/admin/users' });

    expect(await screen.findByText(/Endpoint mavjud emas/)).toBeInTheDocument();
    expect(
      screen.getByText(/Foydalanuvchilar ro'yxati hozircha ko'rsatilmaydi/),
    ).toBeInTheDocument();
    expect(
      screen.getByText('GET /api/v1/admin/users?page=0&size=20'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('row')).not.toBeInTheDocument();
  });

  it('shows an error state with a working retry', async () => {
    apiGet.mockRejectedValue(new Error('boom'));
    renderWithProviders(<AdminUsersPage />, { route: '/admin/users' });

    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent(
      /yuklab bo'lmadi/,
    );

    apiGet.mockResolvedValue(DASHBOARD);
    fireEvent.click(screen.getByRole('button', { name: /Qayta urinish/ }));

    expect(await screen.findByText('27')).toBeInTheDocument();
  });
});
