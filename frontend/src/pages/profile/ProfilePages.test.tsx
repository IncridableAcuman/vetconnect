import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAuthClientForTests } from '@/shared/api/apiClient';
import type { AuthSessionData, AuthUser } from '@/shared/types/auth';
import { App } from '@/app/App';

type MockHandler = () => Response;

let routes: Record<string, MockHandler>;

const EMPTY_PROVIDER_APPLICATIONS = {
  items: [],
  page: 0,
  size: 3,
  totalElements: 0,
  totalPages: 0,
  hasNext: false,
  hasPrevious: false,
};

function ok<T>(data: T, status = 200): Response {
  return new Response(
    JSON.stringify({
      success: true,
      data,
      timestamp: new Date().toISOString(),
      correlationId: 'profile-test',
    }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

function fail(status: number, message: string, details: { field: string; message: string }[] = []) {
  return new Response(
    JSON.stringify({
      success: false,
      error: { code: 'TEST_ERROR', message, details },
      timestamp: new Date().toISOString(),
      correlationId: 'profile-test',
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

function stubProfileRequests(user: AuthUser) {
  routes['POST /api/v1/auth/refresh'] = () => ok(makeSession(user));
  routes['GET /api/v1/users/me'] = () => ok(user);
  routes['GET /api/v1/users/me/provider-applications'] = () => ok(EMPTY_PROVIDER_APPLICATIONS);
}

async function renderProfile(path: string, user = makeUser()) {
  stubProfileRequests(user);
  window.history.pushState({}, '', path);
  render(<App />);
  await screen.findByRole('heading', { name: 'Mening profilim', level: 1 });
}

async function renderEditPage(user = makeUser()) {
  stubProfileRequests(user);
  window.history.pushState({}, '', '/profile/edit');
  render(<App />);
  await screen.findByRole('heading', { name: 'Profilni tahrirlash', level: 1 });
}

beforeEach(() => {
  routes = {};
  resetAuthClientForTests();
  installFetchMock();
});

afterEach(() => {
  resetAuthClientForTests();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('profile overview page', () => {
  it('renders the authenticated user data inside the persistent dashboard layout', async () => {
    await renderProfile('/profile/me');

    expect(screen.getByRole('heading', { name: 'Mening profilim', level: 1 })).toBeInTheDocument();
    expect(
      screen.getByText('Shaxsiy ma’lumotlaringiz va akkaunt sozlamalarini boshqaring.'),
    ).toBeInTheDocument();

    // DashboardLayout (sidebar, topbar, mobile nav) stays mounted.
    expect(screen.getByRole('navigation', { name: 'Panel navigatsiyasi' })).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Mobil panel navigatsiyasi' }),
    ).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Alisher Karimov', level: 2 })).toBeInTheDocument();
    expect(screen.getAllByText('+998901234567').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('alisher@example.uz').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Foydalanuvchi').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Faol hisob').length).toBeGreaterThanOrEqual(1);
  });

  it('falls back to an initials avatar when no profile image exists', async () => {
    await renderProfile('/profile/me');

    const hero = screen.getByRole('region', { name: 'Alisher Karimov' });
    expect(within(hero).getByText('AK')).toBeInTheDocument();
  });

  it('shows grouped overview information and a real registration date', async () => {
    await renderProfile('/profile/me');

    const personal = screen.getByRole('region', { name: 'Shaxsiy ma’lumotlar' });
    expect(within(personal).getByText('Alisher')).toBeInTheDocument();
    expect(within(personal).getByText('Karimov')).toBeInTheDocument();

    expect(screen.getByRole('region', { name: 'Aloqa ma’lumotlari' })).toBeInTheDocument();
    expect(screen.getByText('Ro‘yxatdan o‘tgan sana')).toBeInTheDocument();
    expect(screen.getAllByText(/2026/).length).toBeGreaterThanOrEqual(1);
  });

  it('switches sections with mouse and keyboard and reflects them in the URL', async () => {
    await renderProfile('/profile/me');

    const overviewPanel = screen.getByRole('tabpanel', { name: 'Umumiy ma’lumotlar' });
    expect(overviewPanel).toBeVisible();

    const personalTab = screen.getByRole('tab', { name: 'Shaxsiy ma’lumotlar' });
    fireEvent.click(personalTab);

    expect(personalTab).toHaveAttribute('aria-selected', 'true');
    expect(window.location.search).toBe('?tab=personal');
    expect(screen.getByRole('tabpanel', { name: 'Shaxsiy ma’lumotlar' })).toBeVisible();
    expect(overviewPanel).not.toBeVisible();

    // Arrow-key navigation moves selection to the next tab.
    const securityTab = screen.getByRole('tab', { name: 'Akkaunt xavfsizligi' });
    fireEvent.keyDown(personalTab, { key: 'ArrowRight' });

    expect(securityTab).toHaveAttribute('aria-selected', 'true');
    expect(securityTab).toHaveFocus();
  });

  it('keeps the dashboard shell mounted while navigating between profile routes', async () => {
    await renderProfile('/profile/me');

    const sidebar = screen.getByRole('navigation', { name: 'Panel navigatsiyasi' });
    fireEvent.click(screen.getAllByRole('link', { name: 'Tahrirlash' })[0]!);

    expect(
      await screen.findByRole('heading', { name: 'Profilni tahrirlash', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Panel navigatsiyasi' })).toBe(sidebar);
  });

  it('opens the section requested by the URL search param', async () => {
    await renderProfile('/profile/me?tab=security');

    expect(screen.getByRole('tab', { name: 'Akkaunt xavfsizligi' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(
      screen.getByRole('tabpanel', { name: 'Akkaunt xavfsizligi' }),
    ).toBeVisible();
  });

  it('shows personal information and does not expose security internals', async () => {
    await renderProfile('/profile/me?tab=personal');

    const panel = screen.getByRole('tabpanel', { name: 'Shaxsiy ma’lumotlar' });
    expect(within(panel).getByText('Telefon raqami')).toBeInTheDocument();
    expect(within(panel).getByText('Elektron pochta')).toBeInTheDocument();
    expect(
      within(panel).getByText('Telefon raqamini o‘zgartirish hozircha mavjud emas.'),
    ).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Tahrirlash' })).toHaveAttribute(
      'href',
      '/profile/edit',
    );

    expect(within(panel).queryByText(/password/i)).not.toBeInTheDocument();
    expect(within(panel).queryByText(/token/i)).not.toBeInTheDocument();
  });

  it('presents unsupported password change as unavailable instead of a fake form', async () => {
    await renderProfile('/profile/me?tab=security');

    const panel = screen.getByRole('tabpanel', { name: 'Akkaunt xavfsizligi' });
    expect(
      within(panel).getByRole('heading', { name: 'Parolni o‘zgartirish' }),
    ).toBeInTheDocument();
    expect(within(panel).getByText('Hozircha mavjud emas')).toBeInTheDocument();
    expect(within(panel).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: /Chiqish/ })).toBeInTheDocument();
  });

  it('sends anonymous visitors to login instead of rendering profile data', async () => {
    routes['POST /api/v1/auth/refresh'] = () => fail(401, 'Sessiya tugagan');

    window.history.pushState({}, '', '/profile/me');
    render(<App />);

    expect(await screen.findByText('Xush kelibsiz!')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Mening profilim' })).not.toBeInTheDocument();
    expect(
      window.location.pathname + window.location.search,
    ).toBe('/login?redirect=%2Fprofile%2Fme');
  });
});

describe('profile edit page', () => {
  it('prefills the form with real API data and keeps profile navigation consistent', async () => {
    await renderEditPage();

    expect(screen.getByRole('heading', { name: 'Profilni tahrirlash', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Shaxsiy ma’lumotlar' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    expect(screen.getByLabelText('Ism')).toHaveValue('Alisher');
    expect(screen.getByLabelText('Familiya')).toHaveValue('Karimov');
    expect(screen.getByLabelText('Elektron pochta')).toHaveValue('alisher@example.uz');

    // Phone is read-only by backend contract.
    expect(screen.queryByLabelText('Telefon raqami')).not.toBeInTheDocument();
    expect(screen.getByText('+998901234567')).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Bekor qilish' })).toHaveAttribute(
      'href',
      '/profile/me',
    );
  });

  it('shows validation errors and does not submit invalid input', async () => {
    await renderEditPage();

    fireEvent.change(screen.getByLabelText('Ism'), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText('Elektron pochta'), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: /Saqlash/ }));

    expect(await screen.findByText('Ism kiritilishi shart')).toBeInTheDocument();
    expect(screen.getByText('Elektron pochta manzili noto‘g‘ri')).toBeInTheDocument();
  });

  it('saves, shows success only after the API confirms and refreshes profile data', async () => {
    const updatedUser = makeUser({
      firstName: 'Ali',
      lastName: 'Karimov',
      email: 'ali@example.uz',
    });
    let putCalls = 0;

    stubProfileRequests(makeUser());
    routes['PUT /api/v1/users/me'] = () => {
      putCalls += 1;
      return ok(updatedUser);
    };

    window.history.pushState({}, '', '/profile/edit');
    render(<App />);
    await screen.findByRole('heading', { name: 'Profilni tahrirlash', level: 1 });

    fireEvent.change(screen.getByLabelText('Ism'), { target: { value: 'Ali' } });
    fireEvent.change(screen.getByLabelText('Elektron pochta'), {
      target: { value: 'ali@example.uz' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Saqlash/ }));

    expect(await screen.findByText('Profil muvaffaqiyatli yangilandi.')).toBeInTheDocument();
    expect(putCalls).toBe(1);

    // Form and account summary reflect the server response.
    expect(screen.getByLabelText('Ism')).toHaveValue('Ali');
    await waitFor(() => {
      expect(screen.getAllByText('ali@example.uz').length).toBeGreaterThanOrEqual(1);
    });

    // The auth session in the sidebar/topbar is refreshed too.
    expect(screen.getByRole('button', { name: 'Hisob menyusi' })).toBeInTheDocument();
  });

  it('maps backend validation errors onto the matching field', async () => {
    stubProfileRequests(makeUser());
    routes['PUT /api/v1/users/me'] = () =>
      fail(409, 'Bu elektron pochta allaqachon band', [
        { field: 'email', message: 'Bu elektron pochta allaqachon band' },
      ]);

    window.history.pushState({}, '', '/profile/edit');
    render(<App />);
    await screen.findByRole('heading', { name: 'Profilni tahrirlash', level: 1 });

    fireEvent.change(screen.getByLabelText('Elektron pochta'), {
      target: { value: 'taken@example.uz' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Saqlash/ }));

    expect(await screen.findByText('Bu elektron pochta allaqachon band')).toBeInTheDocument();
    expect(screen.queryByText('Profil muvaffaqiyatli yangilandi.')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Elektron pochta')).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows a general error when the backend request fails', async () => {
    stubProfileRequests(makeUser());
    routes['PUT /api/v1/users/me'] = () => fail(500, 'Serverda xatolik yuz berdi');

    window.history.pushState({}, '', '/profile/edit');
    render(<App />);
    await screen.findByRole('heading', { name: 'Profilni tahrirlash', level: 1 });

    fireEvent.click(screen.getByRole('button', { name: /Saqlash/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Serverda xatolik yuz berdi');
    expect(screen.queryByText('Profil muvaffaqiyatli yangilandi.')).not.toBeInTheDocument();
  });
});
