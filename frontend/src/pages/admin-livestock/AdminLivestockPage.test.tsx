import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LivestockModeration } from '@/entities/livestock';
import { ApiClientError } from '@/shared/api/apiClient';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { AdminLivestockPage } from './AdminLivestockPage';

const apiGet = vi.fn();
const apiPost = vi.fn();
const apiGetBlob = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>('@/shared/api/apiClient');
  return {
    ...actual,
    apiGet: (...args: unknown[]) => apiGet(...args),
    apiPost: (...args: unknown[]) => apiPost(...args),
    apiGetBlob: (...args: unknown[]) => apiGetBlob(...args),
  };
});

const PHOTO = { id: 'p1', url: '/api/v1/livestock/1/photos/p1', displayOrder: 0, primary: true };

const L: LivestockModeration = {
  id: '1', ownerUserId: 'o', title: 'Qoramol', description: 'Sog‘lom qoramol', livestockType: 'CATTLE', breed: 'Holstein', gender: 'FEMALE',
  ageInMonths: 24, weightKg: 400, quantity: 2, price: 12000000, currency: 'UZS', regionId: 'r1', districtId: 'd1', address: '12 Navoi',
  contactPhone: '+998901234567', moderationStatus: 'PENDING', listingStatus: 'ACTIVE', rejectionReason: null,
  reviewedBy: null, reviewedAt: null, isOwnerBlocked: false, deletedAt: null, photos: [PHOTO],
  createdAt: '2026-12-04T00:00:00Z', updatedAt: '2026-12-04T00:00:00Z',
};

function pageOf(items: LivestockModeration[], overrides: Record<string, unknown> = {}) {
  return { items, page: 0, size: 10, totalElements: items.length, totalPages: items.length ? 1 : 0, hasNext: false, hasPrevious: false, ...overrides };
}

function mockDefaultApi() {
  apiGet.mockImplementation((path: string) => {
    if (path === '/locations/regions') return Promise.resolve([{ id: 'r1', code: 'TK', nameUz: 'Toshkent', nameRu: null }]);
    if (path.includes('/districts')) return Promise.resolve([{ id: 'd1', regionId: 'r1', code: 'CH', nameUz: 'Chilonzor', nameRu: null }]);
    if (path.startsWith('/admin/livestock/')) return Promise.resolve(L);
    return Promise.resolve(pageOf([L]));
  });
}

beforeEach(() => {
  apiGet.mockReset();
  apiPost.mockReset();
  apiGetBlob.mockReset();
  apiGetBlob.mockResolvedValue(new Blob());
  mockDefaultApi();
});

describe('AdminLivestockPage', () => {
  it('shows a loading state while the queue is fetched', () => {
    apiGet.mockImplementation((path: string) => (path.startsWith('/admin/livestock') ? new Promise(() => {}) : Promise.resolve([])));
    renderWithProviders(<AdminLivestockPage />);
    expect(screen.getByRole('status')).toHaveTextContent('Yuklanmoqda');
  });

  it('renders the queue with real listing data and both statuses', async () => {
    renderWithProviders(<AdminLivestockPage />);

    expect(await screen.findByText('Qoramol')).toBeInTheDocument();
    expect(screen.getByText(/12.?000.?000 UZS/)).toBeInTheDocument();
    expect(screen.getByText(/Holstein · 2 dona/)).toBeInTheDocument();
    expect(screen.getAllByText('Kutilmoqda').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Faol').length).toBeGreaterThan(0);
    expect(screen.getByText(/Jami:/)).toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path === '/locations/regions') return Promise.resolve([]);
      if (path.includes('/districts')) return Promise.resolve([]);
      return Promise.resolve(pageOf([]));
    });
    renderWithProviders(<AdminLivestockPage />);
    expect(await screen.findByText(/Ko‘rib chiqiladigan e’lonlar yo‘q/)).toBeInTheDocument();
  });

  it('shows an API error with retry', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path === '/locations/regions') return Promise.resolve([]);
      return Promise.reject(new Error('boom'));
    });
    renderWithProviders(<AdminLivestockPage />);
    expect(await screen.findByText('Navbatni yuklashda xatolik.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Qayta urinish' })).toBeInTheDocument();
  });

  it('filters by moderation status', async () => {
    renderWithProviders(<AdminLivestockPage />);
    await screen.findByText('Qoramol');

    fireEvent.click(screen.getByRole('tab', { name: 'Tasdiqlangan' }));
    await waitFor(() =>
      expect(apiGet).toHaveBeenCalledWith('/admin/livestock?page=0&size=10&status=APPROVED'),
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Barchasi' }));
    await waitFor(() =>
      expect(apiGet).toHaveBeenCalledWith('/admin/livestock?page=0&size=10&status=ALL'),
    );
  });

  it('paginates through the queue', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path === '/locations/regions') return Promise.resolve([]);
      if (path.includes('/districts')) return Promise.resolve([]);
      if (path.startsWith('/admin/livestock/')) return Promise.resolve(L);
      return Promise.resolve(pageOf([L], { totalElements: 25, totalPages: 3, hasNext: true }));
    });
    renderWithProviders(<AdminLivestockPage />);
    await screen.findByText('Qoramol');

    fireEvent.click(screen.getByRole('button', { name: /Keyingi/ }));
    await waitFor(() =>
      expect(apiGet).toHaveBeenCalledWith('/admin/livestock?page=1&size=10&status=PENDING'),
    );
  });

  it('loads the review detail with an authenticated photo gallery', async () => {
    renderWithProviders(<AdminLivestockPage />);
    await screen.findByText('Qoramol');

    fireEvent.click(screen.getByRole('button', { name: /Batafsil/ }));

    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/admin/livestock/1'));
    // owner/admin photo access goes through the bearer-authenticated blob API
    await waitFor(() => expect(apiGetBlob).toHaveBeenCalledWith('/livestock/1/photos/p1'));
    expect(await screen.findByText('Egasi (ID)')).toBeInTheDocument();
    expect(screen.getByText('Sog‘lom qoramol')).toBeInTheDocument();
    expect(screen.getByText('+998901234567')).toBeInTheDocument();
  });

  it('approves a pending listing after confirmation and refreshes the queue', async () => {
    apiPost.mockResolvedValue({ ...L, moderationStatus: 'APPROVED' });
    renderWithProviders(<AdminLivestockPage />);
    await screen.findByText('Qoramol');
    fireEvent.click(screen.getByRole('button', { name: /Batafsil/ }));

    const callsBefore = apiGet.mock.calls.filter(([path]) => String(path).startsWith('/admin/livestock?')).length;
    fireEvent.click(await screen.findByRole('button', { name: 'Tasdiqlash' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Ushbu e’lonni tasdiqlaysizmi?')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tasdiqlash' }));

    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/admin/livestock/1/approve'));
    expect(await screen.findByText('E’lon tasdiqlandi.')).toBeInTheDocument();
    // invalidation refetches the queue query
    await waitFor(() =>
      expect(apiGet.mock.calls.filter(([path]) => String(path).startsWith('/admin/livestock?')).length)
        .toBeGreaterThan(callsBefore),
    );
  });

  it('shows the backend conflict message when approval is not allowed', async () => {
    apiPost.mockRejectedValue(new ApiClientError(422, 'INVALID_STATE_TRANSITION', 'Only a pending listing can be approved'));
    renderWithProviders(<AdminLivestockPage />);
    await screen.findByText('Qoramol');
    fireEvent.click(screen.getByRole('button', { name: /Batafsil/ }));

    fireEvent.click(await screen.findByRole('button', { name: 'Tasdiqlash' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tasdiqlash' }));

    expect(await screen.findByText(/Holat o‘zgarishi mumkin emas/)).toBeInTheDocument();
  });

  it('does not offer approval for an already approved listing', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path === '/locations/regions') return Promise.resolve([]);
      if (path.includes('/districts')) return Promise.resolve([]);
      if (path.startsWith('/admin/livestock/')) return Promise.resolve({ ...L, moderationStatus: 'APPROVED' });
      return Promise.resolve(pageOf([{ ...L, moderationStatus: 'APPROVED' }]));
    });
    renderWithProviders(<AdminLivestockPage />);
    await screen.findByText('Qoramol');
    fireEvent.click(screen.getByRole('button', { name: /Batafsil/ }));

    await screen.findByRole('button', { name: 'Rad etish' });
    expect(screen.queryByRole('button', { name: 'Tasdiqlash' })).not.toBeInTheDocument();
  });

  it('requires a non-blank rejection reason of at least 3 characters', async () => {
    renderWithProviders(<AdminLivestockPage />);
    await screen.findByText('Qoramol');
    fireEvent.click(screen.getByRole('button', { name: /Batafsil/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Rad etish' }));

    fireEvent.click(screen.getByRole('button', { name: 'Rad etishni tasdiqlash' }));
    expect(await screen.findByText(/kamida 3 belgidan/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Rad etish sababi/), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rad etishni tasdiqlash' }));
    expect(await screen.findByText(/kamida 3 belgidan/)).toBeInTheDocument();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('rejects with a trimmed reason', async () => {
    apiPost.mockResolvedValue({ ...L, moderationStatus: 'REJECTED', rejectionReason: 'Rasmlar sifatsiz' });
    renderWithProviders(<AdminLivestockPage />);
    await screen.findByText('Qoramol');
    fireEvent.click(screen.getByRole('button', { name: /Batafsil/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Rad etish' }));

    fireEvent.change(screen.getByLabelText(/Rad etish sababi/), { target: { value: '  Rasmlar sifatsiz  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rad etishni tasdiqlash' }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith('/admin/livestock/1/reject', { reason: 'Rasmlar sifatsiz' }),
    );
    expect(await screen.findByText(/E’lon rad etildi/)).toBeInTheDocument();
  });

  it('shows backend validation errors from the reject endpoint', async () => {
    apiPost.mockRejectedValue(new ApiClientError(400, 'VALIDATION_ERROR', 'Rad etish sababi juda qisqa'));
    renderWithProviders(<AdminLivestockPage />);
    await screen.findByText('Qoramol');
    fireEvent.click(screen.getByRole('button', { name: /Batafsil/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Rad etish' }));

    fireEvent.change(screen.getByLabelText(/Rad etish sababi/), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rad etishni tasdiqlash' }));

    expect(await screen.findByText('Rad etish sababi juda qisqa')).toBeInTheDocument();
  });

  it('prevents duplicate approve submissions while the request is pending', async () => {
    let resolveApprove: (value: LivestockModeration) => void = () => {};
    apiPost.mockImplementation(() => new Promise<LivestockModeration>((resolve) => { resolveApprove = resolve; }));
    renderWithProviders(<AdminLivestockPage />);
    await screen.findByText('Qoramol');
    fireEvent.click(screen.getByRole('button', { name: /Batafsil/ }));

    fireEvent.click(await screen.findByRole('button', { name: 'Tasdiqlash' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(1));

    // the action button is disabled while pending; the dialog too
    expect(screen.getByRole('button', { name: /Tasdiqlanmoqda/ })).toBeDisabled();
    resolveApprove({ ...L, moderationStatus: 'APPROVED' });
    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(1));
  });
});
