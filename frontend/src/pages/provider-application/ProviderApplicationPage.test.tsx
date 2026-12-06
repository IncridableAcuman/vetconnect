import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProviderApplication } from '@/entities/provider-application';
import { resetAuthClientForTests } from '@/shared/api/apiClient';
import type { AuthSessionData, AuthUser } from '@/shared/types/auth';
import { App } from '@/app/App';

type MockHandler = () => Response | Promise<Response>;

interface RecordedRequest {
  method: string;
  path: string;
  body?: unknown;
}

let routes: Record<string, MockHandler>;
let requests: RecordedRequest[];
let applicationsState: ProviderApplication[];

function ok<T>(data: T, status = 200): Response {
  return new Response(
    JSON.stringify({
      success: true,
      data,
      timestamp: new Date().toISOString(),
      correlationId: 'provider-application-test',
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
      correlationId: 'provider-application-test',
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
  overrides: Partial<ProviderApplication> = {},
): ProviderApplication {
  return {
    id: '22222222-2222-2222-2222-222222222222',
    userId: '11111111-1111-1111-1111-111111111111',
    status: 'PENDING',
    applicationNote: 'Beshta yillik tajriba',
    reviewedBy: null,
    reviewedAt: null,
    rejectionReason: null,
    createdAt: '2026-12-03T06:55:00Z',
    updatedAt: '2026-12-03T06:55:00Z',
    ...overrides,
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
      const body =
        typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
      requests.push({ method, path, body });

      const handler = routes[`${method} ${path}`];
      if (!handler) {
        throw new Error(`Unexpected request: ${method} ${path}`);
      }
      return handler();
    }),
  );
}

function stubPageRequests(user: AuthUser = makeUser()) {
  routes['POST /api/v1/auth/refresh'] = () => ok(makeSession(user));
  routes['GET /api/v1/users/me/provider-applications'] = () => ok(applicationsState);
}

async function renderPage(user: AuthUser = makeUser()) {
  stubPageRequests(user);
  window.history.pushState({}, '', '/profile/provider-application');
  render(<App />);
  expect(
    await screen.findByRole('heading', { name: 'Provayder arizasi', level: 1 }),
  ).toBeInTheDocument();
  // The header renders before the applications query resolves; wait for the
  // skeleton to be replaced by the loaded workspace.
  await waitFor(() => {
    expect(screen.queryByText('Yuklanmoqda…')).not.toBeInTheDocument();
  });
}

function postRequests() {
  return requests.filter(
    (request) =>
      request.method === 'POST' &&
      request.path === '/api/v1/users/me/provider-applications',
  );
}

beforeEach(() => {
  routes = {};
  requests = [];
  applicationsState = [];
  resetAuthClientForTests();
  installFetchMock();
});

afterEach(() => {
  resetAuthClientForTests();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('provider application page', () => {
  it('shows a loading state while applications are being fetched', async () => {
    routes['POST /api/v1/auth/refresh'] = () => ok(makeSession(makeUser()));
    routes['GET /api/v1/users/me/provider-applications'] = () =>
      new Promise<Response>(() => undefined);
    window.history.pushState({}, '', '/profile/provider-application');

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Provayder arizasi', level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Yuklanmoqda…')).toBeInTheDocument();
  });

  it('shows the onboarding form, applicant summary and empty history when no application exists', async () => {
    await renderPage();

    // Persistent dashboard shell is untouched.
    expect(screen.getByRole('navigation', { name: 'Panel navigatsiyasi' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hisob menyusi' })).toBeInTheDocument();

    // Breadcrumb.
    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(breadcrumb).getByRole('link', { name: 'VetConnect' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(within(breadcrumb).getByRole('link', { name: 'Panel' })).toHaveAttribute(
      'href',
      '/profile',
    );
    expect(within(breadcrumb).getByText('Provayder arizasi')).toHaveAttribute(
      'aria-current',
      'page',
    );

    expect(
      screen.getByRole('heading', { name: 'Provayder bo‘lish uchun ariza yuboring' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Ariza yuborilmagan').length).toBeGreaterThanOrEqual(1);

    // Applicant information comes from the authenticated user, read-only.
    expect(
      screen.getByRole('heading', { name: 'Ariza beruvchi ma’lumotlari' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Alisher Karimov').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('+998901234567').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('alisher@example.uz').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByLabelText(/Ariza izohi/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Arizani yuborish' })).toBeInTheDocument();

    // History is honestly empty.
    const history = screen.getByRole('region', { name: /Arizalar tarixi/ });
    expect(within(history).getByText('Hozircha arizalar tarixi yo‘q')).toBeInTheDocument();
  });

  it('shows the pending state with the submission date and no duplicate submission form', async () => {
    applicationsState = [makeApplication()];
    await renderPage();

    expect(
      screen.getByRole('heading', { name: 'Ariza ko‘rib chiqilmoqda' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Yuborilgan sana').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/2026/).length).toBeGreaterThanOrEqual(1);

    expect(screen.queryByLabelText(/Ariza izohi/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Arizani yuborish' })).not.toBeInTheDocument();

    const history = screen.getByRole('region', { name: /Arizalar tarixi/ });
    expect(within(history).getByText(/Beshta yillik tajriba/)).toBeInTheDocument();
  });

  it('shows the approved state with the decision date, provider links and no form', async () => {
    applicationsState = [
      makeApplication({
        status: 'APPROVED',
        reviewedBy: '33333333-3333-3333-3333-333333333333',
        reviewedAt: '2026-12-04T06:55:00Z',
        updatedAt: '2026-12-04T06:55:00Z',
      }),
    ];
    await renderPage(makeUser({ roles: ['USER', 'PROVIDER'] }));

    expect(
      screen.getByRole('heading', { name: 'Provayder maqomi tasdiqlandi' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Tasdiqlangan sana')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Veterinar profilim/ }),
    ).toHaveAttribute('href', '/provider/veterinary-profile');
    expect(screen.getByRole('link', { name: 'Dorixonalarim' })).toHaveAttribute(
      'href',
      '/provider/pharmacies',
    );

    expect(screen.queryByLabelText(/Ariza izohi/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Arizani yuborish' })).not.toBeInTheDocument();
  });

  it('shows the rejection reason and allows resubmission after rejection', async () => {
    applicationsState = [
      makeApplication({
        status: 'REJECTED',
        reviewedBy: '33333333-3333-3333-3333-333333333333',
        reviewedAt: '2026-12-04T06:55:00Z',
        rejectionReason: 'Tajribani tasdiqlovchi ma’lumot yetarli emas',
        updatedAt: '2026-12-04T06:55:00Z',
      }),
    ];
    await renderPage();

    expect(screen.getByRole('heading', { name: 'Ariza rad etildi' })).toBeInTheDocument();
    expect(
      screen.getAllByText(/Tajribani tasdiqlovchi ma’lumot yetarli emas/).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Rad etilgan sana')).toBeInTheDocument();

    // Backend supports a fresh submission after rejection.
    expect(
      screen.getByRole('heading', { name: 'Qayta ariza yuborish' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Ariza izohi/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Arizani yuborish' })).toBeInTheDocument();
  });

  it('renders the real application history newest-first without inventing records', async () => {
    applicationsState = [
      makeApplication({
        id: '44444444-4444-4444-4444-444444444444',
        status: 'PENDING',
        applicationNote: 'Yangi ariza izohi',
        createdAt: '2026-12-05T06:55:00Z',
        updatedAt: '2026-12-05T06:55:00Z',
      }),
      makeApplication({
        status: 'REJECTED',
        applicationNote: 'Eski ariza izohi',
        rejectionReason: 'Ma’lumot yetarli emas',
        reviewedAt: '2026-12-02T06:55:00Z',
        createdAt: '2026-12-01T06:55:00Z',
        updatedAt: '2026-12-02T06:55:00Z',
      }),
    ];
    await renderPage();

    const history = screen.getByRole('region', { name: /Arizalar tarixi/ });
    expect(within(history).getByText('2 ta ariza')).toBeInTheDocument();

    const items = within(history).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Yangi ariza izohi');
    expect(items[0]).toHaveTextContent('Ko‘rib chiqilmoqda');
    expect(items[1]).toHaveTextContent('Eski ariza izohi');
    expect(items[1]).toHaveTextContent('Rad etilgan');
    expect(items[1]).toHaveTextContent('Ko‘rib chiqilgan sana');
  });

  it('shows an error state with retry and recovers when the API succeeds', async () => {
    let getCalls = 0;
    routes['POST /api/v1/auth/refresh'] = () => ok(makeSession(makeUser()));
    routes['GET /api/v1/users/me/provider-applications'] = () => {
      getCalls += 1;
      return getCalls === 1
        ? fail('INTERNAL_ERROR', 'Serverda xatolik yuz berdi', 500)
        : ok(applicationsState);
    };
    window.history.pushState({}, '', '/profile/provider-application');

    render(<App />);

    expect(
      await screen.findByRole('heading', {
        name: 'Arizalar ma’lumotini yuklab bo‘lmadi',
      }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Qayta urinish/ }));

    expect(await screen.findByLabelText(/Ariza izohi/)).toBeInTheDocument();
    expect(getCalls).toBeGreaterThanOrEqual(2);
  });

  it('rejects an over-long note with a field error and does not call the API', async () => {
    await renderPage();

    const note = screen.getByLabelText(/Ariza izohi/);
    fireEvent.change(note, { target: { value: 'a'.repeat(2001) } });
    fireEvent.click(screen.getByRole('button', { name: 'Arizani yuborish' }));

    expect(
      await screen.findByText('Izoh 2000 belgidan oshmasligi kerak'),
    ).toBeInTheDocument();
    expect(postRequests()).toHaveLength(0);
    // The entered value is preserved for correction.
    expect(note).toHaveValue('a'.repeat(2001));
  });

  it('submits the application, shows success feedback and switches to the pending state', async () => {
    routes['POST /api/v1/users/me/provider-applications'] = () => {
      const created = makeApplication({ applicationNote: 'Yangi tajriba izohi' });
      applicationsState = [created];
      return ok(created, 201);
    };
    await renderPage();

    fireEvent.change(screen.getByLabelText(/Ariza izohi/), {
      target: { value: 'Yangi tajriba izohi' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Arizani yuborish' }));

    expect(
      await screen.findByRole('heading', { name: 'Ariza ko‘rib chiqilmoqda' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Arizangiz muvaffaqiyatli yuborildi')).toBeInTheDocument();

    expect(postRequests()).toHaveLength(1);
    expect(postRequests()[0]?.body).toEqual({ applicationNote: 'Yangi tajriba izohi' });
    expect(screen.queryByRole('button', { name: 'Arizani yuborish' })).not.toBeInTheDocument();
  });

  it('keeps the entered note and shows the server error when submission fails', async () => {
    routes['POST /api/v1/users/me/provider-applications'] = () =>
      fail('INTERNAL_ERROR', 'Arizani yuborishda xatolik yuz berdi', 500);
    await renderPage();

    const note = screen.getByLabelText(/Ariza izohi/);
    fireEvent.change(note, { target: { value: 'Saqlanadigan izoh' } });
    fireEvent.click(screen.getByRole('button', { name: 'Arizani yuborish' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Arizani yuborishda xatolik yuz berdi',
    );
    expect(screen.getByLabelText(/Ariza izohi/)).toHaveValue('Saqlanadigan izoh');
    expect(postRequests()).toHaveLength(1);
  });

  it('prevents a duplicate submission while a request is in flight', async () => {
    let resolvePost: ((response: Response) => void) | undefined;
    routes['POST /api/v1/users/me/provider-applications'] = () =>
      new Promise<Response>((resolve) => {
        resolvePost = resolve;
      });
    await renderPage();

    fireEvent.change(screen.getByLabelText(/Ariza izohi/), {
      target: { value: 'Bitta ariza' },
    });
    const submitButton = screen.getByRole('button', { name: 'Arizani yuborish' });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Yuborilmoqda/ }),
      ).toBeDisabled();
    });

    const form = submitButton.closest('form');
    expect(form).not.toBeNull();
    fireEvent.submit(form!);
    fireEvent.click(submitButton);

    expect(postRequests()).toHaveLength(1);

    resolvePost!(ok(makeApplication({ applicationNote: 'Bitta ariza' }), 201));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Yuborilmoqda/ })).not.toBeInTheDocument();
    });
  });
});
