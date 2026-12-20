import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProviderApplication } from '@/entities/provider-application';
import {
  getAccessToken,
  resetAuthClientForTests,
} from '@/shared/api/apiClient';
import type { AuthSessionData, AuthUser } from '@/shared/types/auth';
import { App } from './App';

type MockHandler = (init?: RequestInit) => Response;

interface RecordedRequest {
  method: string;
  path: string;
  body?: unknown;
  headers: Headers;
  credentials?: RequestCredentials;
}

let routes: Record<string, MockHandler>;
let requests: RecordedRequest[];

function ok<T>(data: T, status = 200): Response {
  return new Response(
    JSON.stringify({
      success: true,
      data,
      timestamp: new Date().toISOString(),
      correlationId: 'test-correlation',
    }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

function fail(code: string, message: string, status: number): Response {
  return new Response(
    JSON.stringify({
      success: false,
      error: { code, message, details: [] },
      timestamp: new Date().toISOString(),
      correlationId: 'test-correlation',
    }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

function noContent(): Response {
  return new Response(null, { status: 204 });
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
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const path = new URL(url).pathname;
    const method = (init?.method ?? 'GET').toUpperCase();
    const body =
      typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    requests.push({
      method,
      path,
      body,
      headers: new Headers(init?.headers),
      credentials: init?.credentials,
    });

    const handler = routes[`${method} ${path}`];
    if (!handler) {
      throw new Error(`Unexpected request: ${method} ${path}`);
    }
    return handler(init);
  });

  vi.stubGlobal('fetch', fetchMock);
}

beforeEach(() => {
  routes = {};
  requests = [];
  resetAuthClientForTests();
  window.history.pushState({}, '', '/');
  installFetchMock();
});

afterEach(() => {
  resetAuthClientForTests();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('authentication flows', () => {
  it('redirects anonymous users from a protected route to login', async () => {
    routes['POST /api/v1/auth/refresh'] = () =>
      fail('INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired', 401);
    window.history.pushState({}, '', '/profile');

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Xush kelibsiz!' }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
    expect(window.location.search).toContain('redirect=%2Fprofile');
    expect(
      requests.filter((request) => request.path === '/api/v1/auth/refresh'),
    ).toHaveLength(1);
  });

  it('restores the session once from the refresh cookie', async () => {
    const profile = makeUser();
    routes['POST /api/v1/auth/refresh'] = () => ok(makeSession(profile));
    window.history.pushState({}, '', '/profile');

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Profil', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('+998901234567').length).toBeGreaterThanOrEqual(1);
    expect(
      requests.filter((request) => request.path === '/api/v1/auth/refresh'),
    ).toHaveLength(1);
  });

  it('logs in with valid credentials and navigates to the profile', async () => {
    const profile = makeUser();
    routes['POST /api/v1/auth/login'] = () => ok(makeSession(profile));
    window.history.pushState({}, '', '/login');

    render(<App />);

    fireEvent.change(screen.getByLabelText('Telefon raqami'), {
      target: { value: '+998901234567' },
    });
    fireEvent.change(screen.getByLabelText('Parol'), {
      target: { value: 'Password123' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Kirish' })[1]!);

    expect(
      await screen.findByRole('heading', { name: 'Profil', level: 1 }),
    ).toBeInTheDocument();

    const loginRequest = requests.find(
      (request) => request.path === '/api/v1/auth/login',
    );
    expect(loginRequest?.body).toEqual({
      phoneNumber: '+998901234567',
      password: 'Password123',
    });
    expect(getAccessToken()).toBe('test-access-token');
  });

  it('shows login validation errors without calling the API', async () => {
    window.history.pushState({}, '', '/login');

    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Kirish' })[1]!);

    expect(
      await screen.findByText('Telefon raqami kiritilishi shart'),
    ).toBeInTheDocument();
    expect(screen.getByText('Parol kiritilishi shart')).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });

  it('registers a new account after validating matching passwords', async () => {
    const profile = makeUser({ firstName: 'Dilnoza', lastName: 'Yusupova' });
    routes['POST /api/v1/auth/register'] = () =>
      ok(makeSession(profile), 201);
    window.history.pushState({}, '', '/register');

    render(<App />);

    fireEvent.change(await screen.findByLabelText('Ism'), {
      target: { value: 'Dilnoza' },
    });
    fireEvent.change(screen.getByLabelText('Familiya'), {
      target: { value: 'Yusupova' },
    });
    fireEvent.change(screen.getByLabelText('Telefon raqami'), {
      target: { value: '+998901234567' },
    });
    fireEvent.change(screen.getByLabelText('Elektron pochta (ixtiyoriy)'), {
      target: { value: 'dilnoza@example.uz' },
    });
    fireEvent.change(screen.getByLabelText('Parol'), {
      target: { value: 'Password123' },
    });
    fireEvent.change(screen.getByLabelText('Parolni tasdiqlash'), {
      target: { value: 'Password123' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Ro‘yxatdan o‘tish' })[1]!); 

    expect(
      await screen.findByRole('heading', { name: 'Profil', level: 1 }),
    ).toBeInTheDocument();

    const registerRequest = requests.find(
      (request) => request.path === '/api/v1/auth/register',
    );
    expect(registerRequest?.body).toEqual({
      firstName: 'Dilnoza',
      lastName: 'Yusupova',
      phoneNumber: '+998901234567',
      password: 'Password123',
      email: 'dilnoza@example.uz',
    });
  });

  it('logs out, clears the access token, and returns to login', async () => {
    const profile = makeUser();
    routes['POST /api/v1/auth/refresh'] = () => ok(makeSession(profile));
    routes['POST /api/v1/auth/logout'] = () => noContent();
    window.history.pushState({}, '', '/profile');

    render(<App />);
    expect(
      await screen.findByRole('heading', { name: 'Profil', level: 1 }),
    ).toBeInTheDocument();

    // After logout the revoked refresh cookie can no longer restore a session.
    routes['POST /api/v1/auth/refresh'] = () =>
      fail('INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired', 401);
    fireEvent.click(screen.getAllByRole('button', { name: /Chiqish/ })[0]!);

    expect(
      await screen.findByRole('heading', { name: 'Xush kelibsiz!' }),
    ).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
    expect(
      requests.some((request) => request.path === '/api/v1/auth/logout'),
    ).toBe(true);
  });

  it('submits a provider application and shows the pending review state', async () => {
    const profile = makeUser();
    let applications: ProviderApplication[] = [];
    const application: ProviderApplication = {
      id: '22222222-2222-2222-2222-222222222222',
      userId: profile.id,
      status: 'PENDING',
      applicationNote: 'Beshta yillik tajriba',
      reviewedBy: null,
      reviewedAt: null,
      rejectionReason: null,
      createdAt: '2026-12-03T06:55:00Z',
      updatedAt: '2026-12-03T06:55:00Z',
    };

    routes['POST /api/v1/auth/refresh'] = () => ok(makeSession(profile));
    routes['GET /api/v1/users/me/provider-applications'] = () =>
      ok(applications);
    routes['POST /api/v1/users/me/provider-applications'] = () => {
      applications = [application];
      return ok(application, 201);
    };
    window.history.pushState({}, '', '/provider-application');

    render(<App />);

    const note = await screen.findByLabelText(/Ariza izohi/);
    fireEvent.change(note, {
      target: { value: 'Beshta yillik tajriba' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Arizani yuborish' }));

    expect(
      await screen.findByRole('heading', { name: 'Ariza ko‘rib chiqilmoqda' }),
    ).toBeInTheDocument();

    const submitRequest = requests.find(
      (request) =>
        request.method === 'POST' &&
        request.path === '/api/v1/users/me/provider-applications',
    );
    expect(submitRequest?.body).toEqual({
      applicationNote: 'Beshta yillik tajriba',
    });
  });

  it('does not loop when the refresh request fails', async () => {
    routes['POST /api/v1/auth/refresh'] = () =>
      fail('INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired', 401);
    window.history.pushState({}, '', '/profile');

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Xush kelibsiz!' }),
    ).toBeInTheDocument();
    expect(
      requests.filter((request) => request.path === '/api/v1/auth/refresh'),
    ).toHaveLength(1);
  });

  it('recovers from 401 via CSRF-protected refresh and retries with rotated bearer token', async () => {
    const profile = makeUser();
    let refreshCalls = 0;
    let applicationsCalls = 0;
    routes['POST /api/v1/auth/refresh'] = () => {
      refreshCalls += 1;
      return ok({
        ...makeSession(profile),
        accessToken: refreshCalls === 1 ? 'initial-access-token' : 'rotated-access-token',
      });
    };
    routes['GET /api/v1/users/me/provider-applications'] = (init) => {
      applicationsCalls += 1;
      const auth = new Headers(init?.headers).get('Authorization');
      if (applicationsCalls === 1 && auth === 'Bearer initial-access-token') {
        return fail('UNAUTHORIZED', 'Access token is invalid or expired', 401);
      }
      return ok([]);
    };

    window.history.pushState({}, '', '/provider-application');
    render(<App />);

    expect(await screen.findByLabelText(/Ariza izohi/)).toBeInTheDocument();

    const refreshReqs = requests.filter((r) => r.path === '/api/v1/auth/refresh');
    expect(refreshReqs).toHaveLength(2);
    expect(refreshReqs[1]?.headers.get('X-CSRF-Protection')).toBe('1');
    expect(refreshReqs[1]?.credentials).toBe('include');

    const appRequests = requests.filter(
      (r) => r.path === '/api/v1/users/me/provider-applications',
    );
    expect(appRequests).toHaveLength(2);
    expect(appRequests[0]?.headers.get('Authorization')).toBe('Bearer initial-access-token');
    expect(appRequests[1]?.headers.get('Authorization')).toBe('Bearer rotated-access-token');
  });

  it('redirects to login when 401 refresh recovery fails', async () => {
    const profile = makeUser();
    let refreshCalls = 0;
    routes['POST /api/v1/auth/refresh'] = () => {
      refreshCalls += 1;
      if (refreshCalls === 1) {
        return ok(makeSession(profile));
      }
      return fail('REFRESH_TOKEN_REUSE_DETECTED', 'Refresh token reuse detected', 401);
    };
    routes['GET /api/v1/users/me/provider-applications'] = () =>
      fail('UNAUTHORIZED', 'Access token is invalid or expired', 401);

    window.history.pushState({}, '', '/provider-application');
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Xush kelibsiz!' }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
    expect(getAccessToken()).toBeNull();
  });
});
