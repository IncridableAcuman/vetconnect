import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { resetAuthClientForTests } from '@/shared/api/apiClient';
import type { AuthSessionData, AuthUser } from '@/shared/types/auth';

type MockHandler = () => Response | Promise<Response>;

let routes: Record<string, MockHandler>;

function ok<T>(data: T): Response {
  return new Response(
    JSON.stringify({
      success: true,
      data,
      timestamp: new Date().toISOString(),
      correlationId: 'admin-routes-test',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

const ADMIN: AuthUser = {
  id: '11111111-1111-1111-1111-111111111111',
  phoneNumber: '+998901200999',
  email: 'admin@vetconnect.uz',
  firstName: 'Dilshod',
  lastName: 'Rahimov',
  accountStatus: 'ACTIVE',
  roles: ['ADMIN'],
  createdAt: '2026-12-03T06:55:00Z',
  updatedAt: '2026-12-03T06:55:00Z',
};

const SESSION: AuthSessionData = {
  accessToken: 'test-access-token',
  tokenType: 'Bearer',
  expiresInSeconds: 900,
  user: ADMIN,
};

const EMPTY_PAGE = {
  items: [],
  page: 0,
  size: 10,
  totalElements: 0,
  totalPages: 0,
  hasNext: false,
  hasPrevious: false,
};

const DASHBOARD = {
  users: { total: 27, active: 24, userRole: 12, providerRole: 11, adminRole: 2, blocked: 3 },
  veterinary: { total: 10, pending: 3, approved: 6, rejected: 1 },
  pharmacy: { total: 12, pending: 2, approved: 9, rejected: 1 },
  livestock: { total: 35, pendingModeration: 6, approved: 20, sold: 4, active: 26, rejected: 3 },
  providerApplications: { total: 14, pending: 4, approved: 9, rejected: 1 },
  recentActivity: { limit: 5, actions: [] },
};

function stubFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const path = new URL(url, 'http://localhost').pathname;
      const method = (init?.method ?? 'GET').toUpperCase();
      const handler = routes[`${method} ${path}`];
      if (!handler) {
        throw new Error(`Unexpected request: ${method} ${path}`);
      }
      return handler();
    }),
  );
}

async function visit(path: string) {
  window.history.pushState({}, '', path);
  render(<App />);
  // Admin shell must mount for every registered admin route.
  return screen.findByRole('navigation', { name: 'Admin bo‘limlari' });
}

beforeEach(() => {
  resetAuthClientForTests();
  routes = {
    'POST /api/v1/auth/refresh': () => ok(SESSION),
    'GET /api/v1/users/me': () => ok(ADMIN),
    'GET /api/v1/admin/dashboard': () => ok(DASHBOARD),
    'GET /api/v1/admin/users': () => ok(EMPTY_PAGE),
    'GET /api/v1/admin/veterinarians': () => ok(EMPTY_PAGE),
    'GET /api/v1/admin/pharmacies': () => ok(EMPTY_PAGE),
    'GET /api/v1/admin/livestock': () => ok(EMPTY_PAGE),
    'GET /api/v1/admin/identity/provider-applications': () => ok(EMPTY_PAGE),
    'GET /api/v1/admin/activity-log': () => ok(EMPTY_PAGE),
  };
  stubFetch();
});

describe('admin routing', () => {
  it.each([
    ['/admin', 'Xush kelibsiz!'],
    ['/admin/users', 'Foydalanuvchilar'],
    ['/admin/provider-applications', 'Provayder arizalari'],
    ['/admin/moderation', 'Moderatsiya'],
    ['/admin/activity-log', 'Faoliyat jurnali'],
    ['/admin/veterinarians', 'Veterinar profillarini moderatsiya qilish'],
    ['/admin/pharmacies', 'Dorixona filiallarini moderatsiya qilish'],
    ['/admin/livestock', 'Chorva e’lonlarini moderatsiya qilish'],
    ['/admin/settings', 'Sozlamalar'],
  ])('renders %s inside the admin layout', async (path, heading) => {
    const nav = await visit(path);

    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    expect(nav).toBeInTheDocument();
    expect(screen.queryByText('Sahifa topilmadi')).not.toBeInTheDocument();
    expect(document.getElementById('admin-main')).toBeInTheDocument();
  });

  it('exposes every sidebar destination as a working link', async () => {
    const nav = await visit('/admin/users');
    const links = within(nav).getAllByRole('link');

    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/admin',
      '/admin/users',
      '/admin/provider-applications',
      '/admin/moderation',
      '/admin/activity-log',
      '/admin/veterinarians',
      '/admin/pharmacies',
      '/admin/livestock',
    ]);
  });

  it('marks the active sidebar item, including nested paths', async () => {
    const nav = await visit('/admin/users');
    expect(within(nav).getByRole('link', { name: 'Users' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Overview' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('keeps an unknown admin URL inside the admin shell', async () => {
    const nav = await visit('/admin/does-not-exist');

    expect(
      await screen.findByRole('heading', { name: 'Admin sahifasi topilmadi' }),
    ).toBeInTheDocument();
    expect(nav).toBeInTheDocument();
  });
});
