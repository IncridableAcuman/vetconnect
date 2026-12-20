import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { resetAuthClientForTests } from '@/shared/api/apiClient';
import type { AuthSessionData, AuthUser } from '@/shared/types/auth';

type MockHandler = () => Response | Promise<Response>;

let routes: Record<string, MockHandler>;

function ok<T>(data: T, status = 200): Response {
  return new Response(
    JSON.stringify({
      success: true,
      data,
      timestamp: new Date().toISOString(),
      correlationId: 'settings-test',
    }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

function fail(status: number, message: string): Response {
  return new Response(
    JSON.stringify({
      success: false,
      error: { code: 'TEST_ERROR', message, details: [] },
      timestamp: new Date().toISOString(),
      correlationId: 'settings-test',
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

function stubSession(user: AuthUser) {
  routes['POST /api/v1/auth/refresh'] = () => ok(makeSession(user));
  routes['GET /api/v1/users/me'] = () => ok(user);
  // Do not overwrite a logout handler installed by an individual test.
  routes['POST /api/v1/auth/logout'] ??= () => new Response(null, { status: 204 });
}

async function renderSettings(path = '/profile/settings', user = makeUser()) {
  stubSession(user);
  window.history.pushState({}, '', path);
  const view = render(<App />);
  await screen.findByRole('heading', { name: 'Sozlamalar', level: 1 });
  return view;
}

const settingsNav = () =>
  screen.getByRole('navigation', { name: 'Sozlamalar bo‘limlari' });

beforeEach(() => {
  routes = {};
  window.localStorage.clear();
  resetAuthClientForTests();
  installFetchMock();
});

afterEach(() => {
  resetAuthClientForTests();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe('settings dashboard', () => {
  it('renders the full-width settings dashboard inside the persistent shell', async () => {
    await renderSettings();

    expect(screen.getByRole('heading', { name: 'Sozlamalar', level: 1 })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Platformadan foydalanish tajribangiz va akkaunt sozlamalarini boshqaring.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText('O‘zgarishlar avtomatik saqlanadi').length,
    ).toBeGreaterThanOrEqual(1);

    // Breadcrumb: VetConnect / Panel / Sozlamalar
    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(breadcrumb).getByRole('link', { name: 'VetConnect' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(within(breadcrumb).getByRole('link', { name: 'Panel' })).toHaveAttribute(
      'href',
      '/profile',
    );
    expect(within(breadcrumb).getByText('Sozlamalar')).toHaveAttribute(
      'aria-current',
      'page',
    );

    // DashboardLayout stays mounted and the page uses its main content area.
    const main = screen.getByRole('main');
    expect(main).toContainElement(screen.getByRole('heading', { name: 'Sozlamalar', level: 1 }));
    expect(main).toContainElement(settingsNav());
    expect(screen.getByRole('navigation', { name: 'Panel navigatsiyasi' })).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Mobil panel navigatsiyasi' }),
    ).toBeInTheDocument();

    // General section is the default and shows real preference values only.
    expect(screen.getByRole('region', { name: 'Umumiy sozlamalar' })).toBeVisible();
    expect(screen.getByText('Joriy sozlamalar')).toBeInTheDocument();
    expect(screen.getByText('O‘zbekcha')).toBeInTheDocument();
    expect(screen.getByText('Yorug‘ rejim')).toBeInTheDocument();
  });

  it('navigates between sections and mirrors the selection in the URL', async () => {
    await renderSettings();

    fireEvent.click(within(settingsNav()).getByRole('link', { name: 'Til' }));

    expect(
      await screen.findByRole('heading', { name: 'Til', level: 2 }),
    ).toBeInTheDocument();
    expect(window.location.search).toBe('?tab=language');
    expect(within(settingsNav()).getByRole('link', { name: 'Til' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.queryByRole('region', { name: 'Umumiy sozlamalar' })).not.toBeInTheDocument();

    fireEvent.click(within(settingsNav()).getByRole('link', { name: 'Xavfsizlik' }));
    expect(
      await screen.findByRole('heading', { name: 'Xavfsizlik', level: 2 }),
    ).toBeInTheDocument();
    expect(window.location.search).toBe('?tab=security');
  });

  it('supports deep links, browser back and forward without remounting the shell', async () => {
    await renderSettings('/profile/settings?tab=notifications');

    expect(
      screen.getByRole('heading', { name: 'Bildirishnomalar', level: 2 }),
    ).toBeInTheDocument();
    expect(
      within(settingsNav()).getByRole('link', { name: /^Bildirishnomalar/ }),
    ).toHaveAttribute('aria-current', 'page');

    const sidebar = screen.getByRole('navigation', { name: 'Panel navigatsiyasi' });

    fireEvent.click(within(settingsNav()).getByRole('link', { name: 'Til' }));
    await screen.findByRole('heading', { name: 'Til', level: 2 });
    fireEvent.click(within(settingsNav()).getByRole('link', { name: 'Xavfsizlik' }));
    await screen.findByRole('heading', { name: 'Xavfsizlik', level: 2 });

    window.history.back();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Til', level: 2 })).toBeInTheDocument(),
    );
    expect(window.location.search).toBe('?tab=language');

    window.history.forward();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Xavfsizlik', level: 2 })).toBeInTheDocument(),
    );
    expect(screen.getByRole('navigation', { name: 'Panel navigatsiyasi' })).toBe(sidebar);
  });

  it('falls back to the general section for unknown tabs', async () => {
    await renderSettings('/profile/settings?tab=does-not-exist');

    expect(screen.getByRole('region', { name: 'Umumiy sozlamalar' })).toBeVisible();
    expect(within(settingsNav()).getByRole('link', { name: 'Umumiy sozlamalar' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('applies and persists the language through the existing i18n provider', async () => {
    const { unmount } = await renderSettings('/profile/settings?tab=language');

    const panel = screen.getByRole('region', { name: 'Til' });
    fireEvent.click(within(panel).getByRole('radio', { name: /Русский/ }));

    expect(
      await screen.findByRole('heading', { name: 'Настройки', level: 1 }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('ru');
    expect(window.localStorage.getItem('vetconnect:language')).toBe('ru');
    expect(
      within(screen.getByRole('region', { name: 'Язык' })).getByText(
        'Язык интерфейса изменён: Русский',
      ),
    ).toBeInTheDocument();

    // A refresh (fresh mount) restores the saved language.
    unmount();
    window.history.pushState({}, '', '/profile/settings?tab=language');
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Настройки', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Язык' })).toBeVisible();
  });

  it('does not offer a theme switch that cannot be applied', async () => {
    await renderSettings('/profile/settings?tab=appearance');

    const panel = screen.getByRole('region', { name: 'Interfeys' });
    expect(within(panel).getByText('Yorug‘ rejim')).toBeInTheDocument();
    expect(within(panel).getByText('Tungi rejim')).toBeInTheDocument();
    expect(within(panel).getByText('Nega faqat yorug‘ rejim?')).toBeInTheDocument();
    expect(within(panel).getAllByText('Mavjud emas')).toHaveLength(2);

    // No switch/radio/checkbox is rendered, so nothing pretends to persist.
    expect(within(panel).queryByRole('switch')).not.toBeInTheDocument();
    expect(within(panel).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(panel).queryByRole('radio')).not.toBeInTheDocument();
  });

  it('shows notification settings as unavailable instead of fake switches', async () => {
    await renderSettings('/profile/settings?tab=notifications');

    const panel = screen.getByRole('region', { name: 'Bildirishnomalar' });
    expect(
      within(panel).getByText('Bildirishnoma sozlamalari hozircha mavjud emas'),
    ).toBeInTheDocument();
    expect(within(panel).getByText('Platforma')).toBeInTheDocument();
    expect(within(panel).getByText('Hisob')).toBeInTheDocument();
    expect(within(panel).getByText('Xizmatlar')).toBeInTheDocument();

    expect(within(panel).queryByRole('switch')).not.toBeInTheDocument();
    expect(within(panel).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(panel).queryByRole('button')).not.toBeInTheDocument();

    // Unsupported sections must not advertise autosave either.
    expect(screen.queryByText('O‘zgarishlar avtomatik saqlanadi')).not.toBeInTheDocument();
  });

  it('shows real security data and a working password form without exposing credentials', async () => {
    await renderSettings('/profile/settings?tab=security');

    const panel = screen.getByRole('region', { name: 'Xavfsizlik' });
    expect(within(panel).getByText('Faol')).toBeInTheDocument();
    expect(within(panel).getByText('Foydalanuvchi')).toBeInTheDocument();
    expect(within(panel).getByText('Parolni o‘zgartirish')).toBeInTheDocument();
    expect(within(panel).getByLabelText('Joriy parol')).toBeInTheDocument();
    expect(within(panel).getByLabelText('Yangi parol')).toBeInTheDocument();
    expect(within(panel).getByLabelText('Yangi parolni tasdiqlang')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Parolni yangilash' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Tizimdan chiqish' })).toBeInTheDocument();

    expect(panel.textContent).not.toMatch(/token|hash|jwt/i);
  });

  it('terminates the session through the real logout endpoint', async () => {
    await renderSettings('/profile/settings?tab=security');

    const logout = vi.fn(() => new Response(null, { status: 204 }));
    routes['POST /api/v1/auth/logout'] = logout;

    fireEvent.click(screen.getByRole('button', { name: 'Tizimdan chiqish' }));

    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('still signs the user out locally when the logout endpoint fails', async () => {
    await renderSettings('/profile/settings?tab=security');
    routes['POST /api/v1/auth/logout'] = () => fail(500, 'Serverda xatolik');

    fireEvent.click(screen.getByRole('button', { name: 'Tizimdan chiqish' }));

    await waitFor(() => expect(window.location.pathname).toBe('/login'));
  });

  it('keeps the compact settings navigation usable on mobile widths', async () => {
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    await renderSettings();

    expect(settingsNav().querySelector('ul')).toHaveClass('overflow-x-auto');
    for (const label of ['Umumiy sozlamalar', 'Interfeys', 'Til', 'Xavfsizlik']) {
      expect(within(settingsNav()).getByRole('link', { name: label })).toBeVisible();
    }
    expect(
      within(settingsNav()).getByRole('link', { name: /^Bildirishnomalar/ }),
    ).toBeVisible();

    fireEvent.click(within(settingsNav()).getByRole('link', { name: 'Interfeys' }));
    expect(await screen.findByRole('heading', { name: 'Interfeys', level: 2 })).toBeVisible();

    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: originalWidth,
    });
  });

  it('has no global save/cancel flow because every supported setting applies immediately', async () => {
    await renderSettings('/profile/settings?tab=language');

    expect(screen.queryByRole('button', { name: /Saqlash/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Bekor qilish/ })).not.toBeInTheDocument();
    expect(
      screen.getAllByText('O‘zgarishlar avtomatik saqlanadi').length,
    ).toBeGreaterThanOrEqual(1);
  });

  it('redirects anonymous visitors to login with a return path', async () => {
    routes['POST /api/v1/auth/refresh'] = () => fail(401, 'Sessiya tugagan');

    window.history.pushState({}, '', '/profile/settings?tab=language');
    render(<App />);

    expect(await screen.findByText('Xush kelibsiz!')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sozlamalar' })).not.toBeInTheDocument();
    expect(window.location.pathname + window.location.search).toBe(
      '/login?redirect=%2Fprofile%2Fsettings%3Ftab%3Dlanguage',
    );
  });
});
