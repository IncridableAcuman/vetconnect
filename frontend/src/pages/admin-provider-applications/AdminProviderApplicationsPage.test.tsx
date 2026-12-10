import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '@/shared/api/apiClient';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { AdminProviderApplicationsPage } from './AdminProviderApplicationsPage';

const apiGet = vi.fn();
const apiPost = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>(
    '@/shared/api/apiClient',
  );
  return {
    ...actual,
    apiGet: (...args: unknown[]) => apiGet(...args),
    apiPost: (...args: unknown[]) => apiPost(...args),
  };
});

const APPLICANT = {
  userId: '33333333-3333-3333-3333-333333333333',
  firstName: 'Ali',
  lastName: 'Valiyev',
  phoneNumber: '+998901112233',
  email: 'ali@example.uz',
  accountStatus: 'ACTIVE',
  roles: ['USER'],
};

const APPLICATION = {
  id: '44444444-4444-4444-4444-444444444444',
  userId: APPLICANT.userId,
  status: 'PENDING',
  applicationNote: 'Veterinary diploma attached',
  reviewedBy: null,
  reviewedAt: null,
  rejectionReason: null,
  createdAt: '2026-01-05T10:00:00Z',
  updatedAt: '2026-01-05T10:00:00Z',
  applicant: APPLICANT,
};

const PAGE = {
  items: [APPLICATION],
  page: 0,
  size: 10,
  totalElements: 12,
  totalPages: 2,
  hasNext: true,
  hasPrevious: false,
};

beforeEach(() => {
  apiGet.mockReset();
  apiPost.mockReset();
  apiGet.mockImplementation((path: string) => {
    if (path.startsWith('/admin/identity/provider-applications?')) return Promise.resolve(PAGE);
    if (path.startsWith('/admin/identity/provider-applications/')) return Promise.resolve(APPLICATION);
    return Promise.resolve(null);
  });
  apiPost.mockResolvedValue(APPLICATION);
});

function renderPage() {
  return renderWithProviders(<AdminProviderApplicationsPage />, {
    route: '/admin/provider-applications',
  });
}

describe('AdminProviderApplicationsPage', () => {
  it('renders applications from the admin endpoint', async () => {
    renderPage();

    expect(await screen.findByText('Ali Valiyev')).toBeInTheDocument();
    expect(screen.getByText('+998901112233')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('Kutilmoqda')).toBeInTheDocument();
    expect(apiGet).toHaveBeenCalledWith(
      expect.stringContaining('/admin/identity/provider-applications?page=0&size=10'),
    );
  });

  it('shows a loading state', async () => {
    let resolve: (value: unknown) => void = () => {};
    apiGet.mockImplementation(
      () => new Promise((resolvePromise) => {
        resolve = resolvePromise;
      }),
    );
    renderPage();

    expect(await screen.findByRole('status')).toBeInTheDocument();
    resolve(PAGE);
    expect(await screen.findByText('Ali Valiyev')).toBeInTheDocument();
  });

  it('shows an error state with retry', async () => {
    apiGet.mockRejectedValueOnce(new Error('boom'));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(/yuklab bo'lmadi/i);
    fireEvent.click(screen.getByRole('button', { name: /Qayta urinish/ }));
    expect(await screen.findByText('Ali Valiyev')).toBeInTheDocument();
  });

  it('shows an empty state', async () => {
    apiGet.mockResolvedValue({ ...PAGE, items: [], totalElements: 0, totalPages: 0, hasNext: false });
    renderPage();

    expect(await screen.findByText('Ariza topilmadi.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('sends search and status filters to the server', async () => {
    renderPage();
    await screen.findByText('Ali Valiyev');

    fireEvent.change(screen.getByLabelText('Qidirish'), { target: { value: 'ali' } });
    fireEvent.click(screen.getByRole('button', { name: 'Qidirish' }));

    await waitFor(() =>
      expect(apiGet).toHaveBeenCalledWith(expect.stringContaining('q=ali')),
    );

    fireEvent.change(screen.getByLabelText('Holat'), { target: { value: 'PENDING' } });
    await waitFor(() => {
      const lastCall = apiGet.mock.calls.at(-1)?.[0] as string;
      expect(lastCall).toContain('status=PENDING');
    });
  });

  it('requests the next page', async () => {
    renderPage();
    await screen.findByText('Ali Valiyev');

    fireEvent.click(screen.getByRole('button', { name: /Keyingi/ }));

    await waitFor(() =>
      expect(apiGet).toHaveBeenCalledWith(expect.stringContaining('page=1')),
    );
  });

  it('opens the detail drawer', async () => {
    renderPage();
    await screen.findByText('Ali Valiyev');

    fireEvent.click(screen.getByRole('button', { name: 'Batafsil' }));

    const drawer = await screen.findByRole('dialog', { name: "Ariza ma'lumotlari" });
    expect(await within(drawer).findByText('ali@example.uz')).toBeInTheDocument();
    expect(within(drawer).getByText('Veterinary diploma attached')).toBeInTheDocument();
  });

  it('approves after confirmation and invalidates the list', async () => {
    renderPage();
    await screen.findByText('Ali Valiyev');
    const callsBefore = apiGet.mock.calls.length;

    fireEvent.click(screen.getByRole('button', { name: /Tasdiqlash/ }));

    const dialog = await screen.findByRole('dialog', { name: 'Arizani tasdiqlash' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tasdiqlash' }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(
        `/admin/identity/provider-applications/${APPLICATION.id}/approve`,
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(await screen.findByText(/Ariza tasdiqlandi/)).toBeInTheDocument();
    await waitFor(() => expect(apiGet.mock.calls.length).toBeGreaterThan(callsBefore));
  });

  it('validates the rejection reason before calling the API', async () => {
    renderPage();
    await screen.findByText('Ali Valiyev');

    fireEvent.click(screen.getByRole('button', { name: /Rad etish/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Arizani rad etish' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rad etish' }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent(/kamida 3 belgi/);
    expect(apiPost).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText('Rad etish sababi (majburiy)'), {
      target: { value: 'hujjatlar to‘liq emas' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rad etish' }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(
        `/admin/identity/provider-applications/${APPLICATION.id}/reject`,
        { reason: 'hujjatlar to‘liq emas' },
      ),
    );
  });

  it('shows a friendly message on a state conflict', async () => {
    apiPost.mockRejectedValue(
      new ApiClientError(409, 'INVALID_STATE_TRANSITION', 'Already reviewed'),
    );
    renderPage();
    await screen.findByText('Ali Valiyev');

    fireEvent.click(screen.getByRole('button', { name: /Tasdiqlash/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Arizani tasdiqlash' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tasdiqlash' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/holati o‘zgargan/i);
  });
});
