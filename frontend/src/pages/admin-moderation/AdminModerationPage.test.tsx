import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '@/shared/api/apiClient';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { AdminModerationPage } from './AdminModerationPage';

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

const DASHBOARD = {
  users: { total: 27, active: 24, userRole: 12, providerRole: 11, adminRole: 2, blocked: 3 },
  veterinary: { total: 10, pending: 3, approved: 6, rejected: 1 },
  pharmacy: { total: 12, pending: 2, approved: 9, rejected: 1 },
  livestock: { total: 35, pendingModeration: 6, approved: 20, sold: 4, active: 26, rejected: 3 },
  providerApplications: { total: 14, pending: 4, approved: 9, rejected: 1 },
  recentActivity: { limit: 5, actions: [] },
};

const VET = {
  id: '55555555-5555-5555-5555-555555555555',
  providerUserId: '99999999-9999-9999-9999-999999999999',
  firstName: 'Ali',
  lastName: 'Valiyev',
  professionalTitle: 'Dr. vet. med.',
  specialization: 'Cattle',
  experienceYears: 8,
  education: 'Institute',
  description: 'Experienced veterinarian',
  phone: '+998901112233',
  regionId: 'region',
  districtId: 'district',
  address: '12 Navoi street',
  approvalStatus: 'PENDING',
  rejectionStatus: null,
  rejectionReason: null,
  createdAt: '2026-01-05T10:00:00Z',
  updatedAt: '2026-01-05T10:00:00Z',
  reviewedBy: null,
  reviewedAt: null,
  ownerBlocked: false,
};

const VET_PAGE = {
  items: [VET],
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
    if (path === '/admin/dashboard') return Promise.resolve(DASHBOARD);
    if (path.startsWith('/admin/veterinarians?')) return Promise.resolve(VET_PAGE);
    if (path.startsWith('/admin/veterinarians/')) return Promise.resolve(VET);
    return Promise.resolve({ items: [], totalElements: 0, totalPages: 0, hasNext: false, hasPrevious: false });
  });
  apiPost.mockResolvedValue(VET);
});

function renderPage() {
  return renderWithProviders(<AdminModerationPage />, { route: '/admin/moderation' });
}

async function openVeterinaryQueue() {
  renderPage();
  fireEvent.click(screen.getByRole('tab', { name: 'Veterinariya' }));
  await screen.findByText('Ali Valiyev');
}

describe('AdminModerationPage', () => {
  it('renders the unified overview with pending counts per category', async () => {
    renderPage();

    expect(await screen.findAllByText('kutilayotgan yozuv')).toHaveLength(3);
    expect(screen.getAllByRole('button', { name: 'Navbatni ochish' })).toHaveLength(3);
    expect(apiGet).toHaveBeenCalledWith('/admin/dashboard');
  });

  it('opens a category queue and shows a loading state', async () => {
    let resolve: (value: unknown) => void = () => {};
    apiGet.mockImplementation((path: string) => {
      if (path === '/admin/dashboard') return Promise.resolve(DASHBOARD);
      return new Promise((resolvePromise) => {
        resolve = resolvePromise;
      });
    });
    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: 'Veterinariya' }));

    expect(await screen.findByRole('status')).toBeInTheDocument();
    resolve(VET_PAGE);
    expect(await screen.findByText('Ali Valiyev')).toBeInTheDocument();
  });

  it('shows an error state with retry for a queue', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path === '/admin/dashboard') return Promise.resolve(DASHBOARD);
      return Promise.reject(new Error('boom'));
    });
    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: 'Veterinariya' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Navbatni yuklab bo‘lmadi/);
    fireEvent.click(screen.getByRole('button', { name: /Qayta urinish/ }));
    expect(apiGet.mock.calls.filter(([path]) => String(path).startsWith('/admin/veterinarians?')).length)
      .toBeGreaterThan(1);
  });

  it('shows an empty state', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path === '/admin/dashboard') return Promise.resolve(DASHBOARD);
      return Promise.resolve({ items: [], totalElements: 0, totalPages: 0, hasNext: false, hasPrevious: false });
    });
    renderPage();
    fireEvent.click(screen.getByRole('tab', { name: 'Veterinariya' }));

    expect(await screen.findByText('Bu holatda yozuv yo‘q.')).toBeInTheDocument();
  });

  it('sends the status filter and page to the server', async () => {
    await openVeterinaryQueue();

    fireEvent.change(screen.getByLabelText('Holat'), { target: { value: 'APPROVED' } });
    await waitFor(() => {
      const last = apiGet.mock.calls.at(-1)?.[0] as string;
      expect(last).toContain('/admin/veterinarians?');
      expect(last).toContain('status=APPROVED');
      expect(last).toContain('page=0');
    });

    const nextButton = screen.getByRole('button', { name: /Keyingi/ });
    await waitFor(() => expect(nextButton).toBeEnabled());
    fireEvent.click(nextButton);
    await waitFor(() => {
      const last = apiGet.mock.calls.at(-1)?.[0] as string;
      expect(last).toContain('page=1');
    });
  });

  it('opens the detail drawer from the queue', async () => {
    await openVeterinaryQueue();

    fireEvent.click(screen.getByRole('button', { name: 'Batafsil' }));

    const drawer = await screen.findByRole('dialog', { name: 'Ali Valiyev' });
    expect(await within(drawer).findByText('+998901112233')).toBeInTheDocument();
    expect(apiGet).toHaveBeenCalledWith(`/admin/veterinarians/${VET.id}`);
  });

  it('approves from the detail drawer and invalidates the unified queue', async () => {
    await openVeterinaryQueue();
    fireEvent.click(screen.getByRole('button', { name: 'Batafsil' }));
    const drawer = await screen.findByRole('dialog', { name: 'Ali Valiyev' });
    await within(drawer).findByText('+998901112233');
    const queueCallsBefore = apiGet.mock.calls
      .filter(([path]) => String(path).startsWith('/admin/veterinarians?')).length;

    fireEvent.click(within(drawer).getByRole('button', { name: 'Tasdiqlash' }));
    const confirmDialog = await screen.findByRole('dialog', { name: /tasdiqlaysizmi/ });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Tasdiqlash' }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(`/admin/veterinarians/${VET.id}/approve`),
    );
    await waitFor(() =>
      expect(
        apiGet.mock.calls.filter(([path]) => String(path).startsWith('/admin/veterinarians?')).length,
      ).toBeGreaterThan(queueCallsBefore),
    );
  });

  it('validates the rejection reason before calling the API', async () => {
    await openVeterinaryQueue();
    fireEvent.click(screen.getByRole('button', { name: 'Batafsil' }));
    const drawer = await screen.findByRole('dialog', { name: 'Ali Valiyev' });
    await within(drawer).findByText('+998901112233');

    fireEvent.click(within(drawer).getByRole('button', { name: 'Rad etish' }));
    fireEvent.click(within(drawer).getByRole('button', { name: 'Rad etishni tasdiqlash' }));

    expect(within(drawer).getByRole('alert')).toHaveTextContent(/kamida 3 belgi/);
    expect(apiPost).not.toHaveBeenCalled();

    fireEvent.change(within(drawer).getByLabelText('Rad etish sababi (majburiy)'), {
      target: { value: 'hujjatlar to‘liq emas' },
    });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Rad etishni tasdiqlash' }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(`/admin/veterinarians/${VET.id}/reject`, {
        reason: 'hujjatlar to‘liq emas',
      }),
    );
  });

  it('shows a 403 error from the server without hiding it', async () => {
    apiPost.mockRejectedValue(new ApiClientError(403, 'FORBIDDEN', 'Ruxsat yo‘q'));
    await openVeterinaryQueue();
    fireEvent.click(screen.getByRole('button', { name: 'Batafsil' }));
    const drawer = await screen.findByRole('dialog', { name: 'Ali Valiyev' });
    await within(drawer).findByText('+998901112233');

    fireEvent.click(within(drawer).getByRole('button', { name: 'Tasdiqlash' }));
    const confirmDialog = await screen.findByRole('dialog', { name: /tasdiqlaysizmi/ });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Tasdiqlash' }));

    expect(await within(drawer).findByRole('alert')).toHaveTextContent(/Ruxsat yo‘q/);
  });

  it('shows a 409 conflict from the server', async () => {
    apiPost.mockRejectedValue(
      new ApiClientError(409, 'INVALID_STATE_TRANSITION', 'Holat o‘zgargan'),
    );
    await openVeterinaryQueue();
    fireEvent.click(screen.getByRole('button', { name: 'Batafsil' }));
    const drawer = await screen.findByRole('dialog', { name: 'Ali Valiyev' });
    await within(drawer).findByText('+998901112233');

    fireEvent.click(within(drawer).getByRole('button', { name: 'Tasdiqlash' }));
    const confirmDialog = await screen.findByRole('dialog', { name: /tasdiqlaysizmi/ });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Tasdiqlash' }));

    expect(await within(drawer).findByRole('alert')).toHaveTextContent(/Holat o‘zgargan/);
  });
});
