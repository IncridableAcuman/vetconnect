import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProviderApplication } from '@/entities/provider-application';
import {
  resetAuthClientForTests,
} from '@/shared/api/apiClient';
import type { AuthSessionData, AuthUser } from '@/shared/types/auth';
import { App } from './App';

type MockHandler = () => Response;

let routes: Record<string, MockHandler>;

function ok<T>(data: T, status = 200): Response {
  return new Response(
    JSON.stringify({
      success: true,
      data,
      timestamp: new Date().toISOString(),
      correlationId: 'dashboard-test',
    }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    phoneNumber: '+998901234567',
    email: 'alisher@example.uz',
    firstName: 'Alisher',
    lastName: 'Karimov',
    accountStatus: 'ACTIVE',
    roles: ['USER'],
    createdAt: '2026-12-03T06:55:00Z',
    updatedAt: '2026-12-03T06:55:00Z',
    ...overrides,
  };
}

function makeSession(user: AuthUser): AuthSessionData {
  return {
    accessToken: 'test-access-token',
    tokenType: 'Bearer',
    expiresInSeconds: 900,
    user,
  };
}

function makeApplication(
  status: ProviderApplication['status'],
): ProviderApplication {
  return {
    id: '22222222-2222-2222-2222-222222222222',
    userId: '11111111-1111-1111-1111-111111111111',
    status,
    applicationNote: 'Beshta yillik tajriba',
    reviewedBy: null,
    reviewedAt: null,
    rejectionReason: null,
    createdAt: '2026-12-03T06:55:00Z',
    updatedAt: '2026-12-03T06:55:00Z',
  };
}

function installFetchMock(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      const path = new URL(url).pathname;
      const method = (init?.method ?? 'GET').toUpperCase();
      const handler = routes[`${method} ${path}`];

      if (!handler) {
        throw new Error(`Unexpected request: ${method} ${path}`);
      }
      return handler();
    }),
  );
}

function stubDashboardRequests(user: AuthUser, applications: ProviderApplication[]) {
  routes['POST /api/v1/auth/refresh'] = () => ok(makeSession(user));
  routes['GET /api/v1/users/me/provider-applications'] = () => ok(applications);
}

async function renderDashboard(
  user = makeUser(),
  applications: ProviderApplication[] = [],
) {
  stubDashboardRequests(user, applications);
  render(<App />);
  await screen.findByRole('heading', { name: 'Profil', level: 1 });
}

beforeEach(() => {
  routes = {};
  resetAuthClientForTests();
  window.history.pushState({}, '', '/profile');
  installFetchMock();
});

afterEach(() => {
  resetAuthClientForTests();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('user dashboard', () => {
  it('renders the dashboard shell, welcome hero and service shortcuts', async () => {
    await renderDashboard();

    expect(
      screen.getByRole('navigation', { name: 'Panel navigatsiyasi' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Mobil panel navigatsiyasi' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Xush kelibsiz/ , level: 2 }),
    ).toHaveTextContent('Xush kelibsiz, Alisher!');

    const heroCta = screen.getByRole('link', { name: /Xizmatlarni ko‘rish/ });
    expect(heroCta).toHaveAttribute('href', '/#xizmatlar');

    expect(screen.getByRole('heading', { name: 'Veterinarlar', level: 3 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dorixonalar', level: 3 })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Chorva e’lonlari', level: 3 }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole('heading', { name: 'Mening faoliyatim', level: 2 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'So‘nggi e’lonlarim', level: 2 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Hozircha e’lonlar yo‘q')).toBeInTheDocument();

    // The dashboard owns the viewport: no public footer is rendered.
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
  });

  it('shows placeholder metrics instead of fabricated activity numbers', async () => {
    await renderDashboard();

    expect(screen.getAllByLabelText('Ma’lumot mavjud emas')).toHaveLength(4);
    expect(
      screen.getByText(/backend tomonidan hali taqdim etilmaydi/),
    ).toBeInTheDocument();
    expect(screen.queryByText('1 240')).not.toBeInTheDocument();
  });

  it('shows the real account status and marks the active route', async () => {
    await renderDashboard();

    const sidebar = screen.getByRole('navigation', { name: 'Panel navigatsiyasi' });
    expect(within(sidebar).getByRole('link', { name: 'Bosh panel' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    const statusPanel = screen.getByRole('complementary', {
      name: 'Hisob ma’lumotlari',
    });
    expect(within(statusPanel).getByText('Faol hisob')).toBeInTheDocument();
    expect(within(statusPanel).getByText('Foydalanuvchi')).toBeInTheDocument();
    expect(
      within(statusPanel).getByText('+998901234567'),
    ).toBeInTheDocument();
  });

  it('opens the account dropdown and closes it with Escape', async () => {
    await renderDashboard();

    fireEvent.click(screen.getByRole('button', { name: 'Hisob menyusi' }));

    const menu = screen.getByRole('group', { name: 'Hisob menyusi' });
    expect(within(menu).getByRole('link', { name: 'Mening profilim' })).toHaveAttribute(
      'href',
      '/profile/me',
    );
    expect(within(menu).getByRole('link', { name: 'Sozlamalar' })).toHaveAttribute(
      'href',
      '/profile/settings',
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Hisob menyusi' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hisob menyusi' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('shows the latest provider application status returned by the API', async () => {
    await renderDashboard(makeUser(), [makeApplication('PENDING')]);

    expect(await screen.findByText('Ko‘rib chiqilmoqda')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Ariza holatini ko‘rish' }),
    ).toHaveAttribute('href', '/provider-application');
  });

  it('does not offer a new application when the account is already a provider', async () => {
    await renderDashboard(makeUser({ roles: ['USER', 'PROVIDER'] }));

    expect(await screen.findByText('Maqom faol')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Profilni tahrirlash' })).toHaveAttribute(
      'href',
      '/profile/edit',
    );
    expect(screen.queryByRole('link', { name: 'Ariza berish' })).not.toBeInTheDocument();
  });
});
