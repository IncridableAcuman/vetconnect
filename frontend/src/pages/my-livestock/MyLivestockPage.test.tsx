import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LivestockOwner } from '@/entities/livestock';
import { MyLivestockPage } from './MyLivestockPage';
import { LivestockCreatePage } from './LivestockCreatePage';
import { LivestockEditPage } from './LivestockEditPage';
import { LivestockOwnerViewPage } from './LivestockOwnerViewPage';

const apiGet = vi.fn();
const apiPost = vi.fn();
const apiPatch = vi.fn();
const apiDelete = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>('@/shared/api/apiClient');
  return {
    ...actual,
    apiGet: (...args: unknown[]) => apiGet(...args),
    apiPost: (...args: unknown[]) => apiPost(...args),
    apiPatch: (...args: unknown[]) => apiPatch(...args),
    apiDelete: (...args: unknown[]) => apiDelete(...args),
  };
});

vi.mock('@/app/providers/AuthProvider', () => ({
  useAuth: () => ({ user: { phoneNumber: '+998901234567' }, status: 'authenticated' }),
}));

function listing(overrides: Partial<LivestockOwner> = {}): LivestockOwner {
  return {
    id: '1',
    ownerUserId: 'o',
    title: 'Qoramol',
    description: 'Sog‘lom qoramol',
    livestockType: 'CATTLE',
    breed: 'Holstein',
    gender: 'MALE',
    ageInMonths: 24,
    weightKg: 400,
    quantity: 2,
    price: 12000000,
    currency: 'UZS',
    regionId: 'r1',
    districtId: 'd1',
    address: '12 Navoi',
    contactPhone: '+998901234567',
    moderationStatus: 'PENDING',
    listingStatus: 'ACTIVE',
    rejectionReason: null,
    photos: [],
    createdAt: '2026-12-04T00:00:00Z',
    updatedAt: '2026-12-04T00:00:00Z',
    ...overrides,
  };
}

const APPROVED_INACTIVE = listing({
  id: '2',
  title: 'Qo‘y',
  livestockType: 'SHEEP',
  moderationStatus: 'APPROVED',
  listingStatus: 'INACTIVE',
  price: 3000000,
});

const REJECTED = listing({
  id: '3',
  title: 'Ot',
  livestockType: 'HORSE',
  moderationStatus: 'REJECTED',
  rejectionReason: 'Litsenziya yo‘q',
});

const STATS = { total: 3, active: 2, pending: 1, sold: 0, rejected: 1 };

const page = (items: LivestockOwner[], overrides: Record<string, unknown> = {}) => ({
  items,
  page: 0,
  size: 10,
  totalElements: items.length,
  totalPages: 1,
  hasNext: false,
  hasPrevious: false,
  ...overrides,
});

function renderOwnerDashboard(initialRoute = '/profile/listings') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <Routes>
          <Route path="/profile/listings" element={<MyLivestockPage />} />
          <Route path="/profile/listings/new" element={<LivestockCreatePage />} />
          <Route path="/profile/listings/:id" element={<LivestockOwnerViewPage />} />
          <Route path="/profile/listings/:id/edit" element={<LivestockEditPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  apiGet.mockReset();
  apiPost.mockReset();
  apiPatch.mockReset();
  apiDelete.mockReset();
  apiGet.mockImplementation((path: string) => {
    if (path === '/locations/regions') return Promise.resolve([{ id: 'r1', code: 'TK', nameUz: 'Toshkent', nameRu: null }]);
    if (path.includes('/districts')) return Promise.resolve([{ id: 'd1', regionId: 'r1', code: 'CH', nameUz: 'Chilonzor', nameRu: null }]);
    if (path === '/my/livestock/stats') return Promise.resolve(STATS);
    if (path.startsWith('/my/livestock/')) return Promise.resolve(listing());
    if (path.startsWith('/my/livestock?')) return Promise.resolve(page([listing(), APPROVED_INACTIVE, REJECTED]));
    return Promise.reject(new Error(`unexpected GET ${path}`));
  });
});

describe('MyLivestockPage', () => {
  it('shows a loading state while listings are fetched', () => {
    apiGet.mockImplementation((path: string) => {
      if (path.startsWith('/my/livestock')) return new Promise(() => {});
      return Promise.resolve([]);
    });
    renderOwnerDashboard();
    expect(screen.getByRole('status')).toHaveTextContent('Yuklanmoqda');
  });

  it('lists owned listings with real statistics and separate status badges', async () => {
    renderOwnerDashboard();

    expect(await screen.findByText('Qoramol')).toBeInTheDocument();
    expect(screen.getByText('Qo‘y')).toBeInTheDocument();
    expect(screen.getByText('Ot')).toBeInTheDocument();

    // statistics come from GET /my/livestock/stats, not from the loaded page
    const stats = screen.getByRole('region', { name: 'Statistika' });
    expect(within(stats).getByText('Jami e’lonlar')).toBeInTheDocument();
    expect(within(stats).getByText('3')).toBeInTheDocument();
    expect(within(stats).getByText('Faol')).toBeInTheDocument();
    expect(within(stats).getByText('Moderatsiyada')).toBeInTheDocument();

    // moderation and listing status are shown independently
    expect(screen.getAllByText('Kutilmoqda').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Tasdiqlangan').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rad etilgan').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Faol').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Nofaol').length).toBeGreaterThan(0);

    // rejection reason is surfaced
    expect(screen.getByText(/Litsenziya yo‘q/)).toBeInTheDocument();
  });

  it('filters by moderation and listing status', async () => {
    renderOwnerDashboard();
    await screen.findByText('Qoramol');

    fireEvent.click(screen.getByRole('tab', { name: 'Rad etilgan' }));
    expect(await screen.findByText('Ot')).toBeInTheDocument();
    expect(screen.queryByText('Qoramol')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Faol' }));
    expect(await screen.findByText('Qoramol')).toBeInTheDocument();
    expect(screen.queryByText('Qo‘y')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Barchasi' }));
    expect(await screen.findByText('Qo‘y')).toBeInTheDocument();
  });

  it('shows the empty state when the owner has no listings', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path === '/locations/regions') return Promise.resolve([]);
      if (path === '/my/livestock/stats') return Promise.resolve({ total: 0, active: 0, pending: 0, sold: 0, rejected: 0 });
      if (path.startsWith('/my/livestock')) return Promise.resolve(page([]));
      return Promise.reject(new Error(`unexpected GET ${path}`));
    });
    renderOwnerDashboard();
    expect(await screen.findByText(/Hozircha e’lonlar yo‘q/)).toBeInTheDocument();
  });

  it('shows an API error with a retry action', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path === '/locations/regions') return Promise.resolve([]);
      if (path === '/my/livestock/stats') return Promise.resolve(STATS);
      if (path.startsWith('/my/livestock')) return Promise.reject(new Error('boom'));
      return Promise.resolve([]);
    });
    renderOwnerDashboard();
    expect(await screen.findByText('Yuklashda xatolik.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Qayta urinish' })).toBeInTheDocument();
  });

  it('paginates on the server', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path === '/locations/regions') return Promise.resolve([]);
      if (path === '/my/livestock/stats') return Promise.resolve(STATS);
      if (path.startsWith('/my/livestock?')) {
        return Promise.resolve(page([listing()], { totalElements: 25, totalPages: 3, hasNext: true }));
      }
      return Promise.reject(new Error(`unexpected GET ${path}`));
    });
    renderOwnerDashboard();
    await screen.findByText('Qoramol');

    fireEvent.click(screen.getByRole('button', { name: /Keyingi/ }));
    await waitFor(() =>
      expect(apiGet).toHaveBeenCalledWith('/my/livestock?page=1&size=10'),
    );
  });

  it('soft-deletes a listing after confirmation', async () => {
    apiDelete.mockResolvedValue(undefined);
    renderOwnerDashboard();
    await screen.findByText('Qoramol');

    fireEvent.click(screen.getAllByRole('button', { name: /O‘chirish/ })[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Ushbu e’lonni o‘chirishni xohlaysizmi?')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'O‘chirish' }));

    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith('/my/livestock/1'));
    expect(await screen.findByRole('status')).toHaveTextContent('o‘chirildi');
  });

  it('resubmits a rejected listing and toggles listing status', async () => {
    apiPost.mockResolvedValue(listing());
    apiPatch.mockResolvedValue(listing());
    renderOwnerDashboard();
    await screen.findByText('Qoramol');

    fireEvent.click(screen.getByRole('button', { name: /Qayta yuborish/ }));
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/my/livestock/3/resubmit'));

    fireEvent.click(screen.getAllByRole('button', { name: /Nofaol qilish/ })[0]!);
    await waitFor(() =>
      expect(apiPatch).toHaveBeenCalledWith('/my/livestock/1/status', { listingStatus: 'INACTIVE' }),
    );
  });

  it('opens the premium creation workspace from “Yangi e’lon”', async () => {
    renderOwnerDashboard();
    await screen.findByText('Qoramol');
    fireEvent.click(screen.getByRole('button', { name: /Yangi e’lon/ }));
    expect(await screen.findByRole('heading', { name: 'Yangi chorva e’loni' })).toBeInTheDocument();
  });
});
