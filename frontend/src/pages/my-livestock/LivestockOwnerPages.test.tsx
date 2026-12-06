import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LivestockOwner } from '@/entities/livestock';
import { LivestockEditPage } from './LivestockEditPage';
import { LivestockOwnerViewPage } from './LivestockOwnerViewPage';

const apiGet = vi.fn();
const apiPut = vi.fn();
const apiPatch = vi.fn();
const apiDelete = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>('@/shared/api/apiClient');
  return {
    ...actual,
    apiGet: (...args: unknown[]) => apiGet(...args),
    apiPut: (...args: unknown[]) => apiPut(...args),
    apiPatch: (...args: unknown[]) => apiPatch(...args),
    apiDelete: (...args: unknown[]) => apiDelete(...args),
    apiPost: vi.fn(),
    apiGetBlob: vi.fn().mockResolvedValue(new Blob()),
  };
});

vi.mock('@/app/providers/AuthProvider', () => ({
  useAuth: () => ({ user: { phoneNumber: '+998901234567' }, status: 'authenticated' }),
}));

const LISTING: LivestockOwner = {
  id: '1',
  ownerUserId: 'owner-1',
  title: 'Qoramol',
  description: 'Sog‘lom qoramol',
  livestockType: 'CATTLE',
  breed: 'Holstein',
  gender: 'FEMALE',
  ageInMonths: 24,
  weightKg: 400,
  quantity: 2,
  price: 12000000,
  currency: 'UZS',
  regionId: 'r1',
  districtId: 'd1',
  address: '12 Navoi',
  contactPhone: '+998901234567',
  moderationStatus: 'APPROVED',
  listingStatus: 'ACTIVE',
  rejectionReason: null,
  photos: [{ id: 'p1', url: '/x/p1', displayOrder: 0, primary: true }],
  createdAt: '2026-12-04T00:00:00Z',
  updatedAt: '2026-12-05T00:00:00Z',
};

function renderRoute(path: string, element: React.ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/profile/listings" element={<p>LIST ROUTE</p>} />
          <Route path="/profile/listings/:id" element={element} />
          <Route path="/profile/listings/:id/edit" element={element} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  apiGet.mockReset();
  apiPut.mockReset();
  apiPatch.mockReset();
  apiDelete.mockReset();
  apiGet.mockImplementation((path: string) => {
    if (path === '/locations/regions') return Promise.resolve([{ id: 'r1', code: 'TK', nameUz: 'Toshkent', nameRu: null }]);
    if (path.includes('/districts')) return Promise.resolve([{ id: 'd1', regionId: 'r1', code: 'CH', nameUz: 'Chilonzor', nameRu: null }]);
    if (path === '/my/livestock/1') return Promise.resolve(LISTING);
    return Promise.reject(new Error(`unexpected GET ${path}`));
  });
});

describe('LivestockOwnerViewPage', () => {
  it('shows the owner management view with real data and moderation state', async () => {
    renderRoute('/profile/listings/1', <LivestockOwnerViewPage />);

    expect(await screen.findByRole('heading', { name: 'Qoramol' })).toBeInTheDocument();
    expect(screen.getAllByText(/12.?000.?000 UZS/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Tasdiqlangan').length).toBeGreaterThan(0);
    expect(screen.getByText('Holstein')).toBeInTheDocument();
    expect(screen.getByText('+998901234567')).toBeInTheDocument();
    // photo manager for the real listing
    expect(screen.getByText('Rasmlar (1/5)')).toBeInTheDocument();
  });

  it('deactivates an active listing from the detail view', async () => {
    apiPatch.mockResolvedValue({ ...LISTING, listingStatus: 'INACTIVE' });
    renderRoute('/profile/listings/1', <LivestockOwnerViewPage />);
    await screen.findByRole('heading', { name: 'Qoramol' });

    fireEvent.click(screen.getByRole('button', { name: /Nofaol qilish/ }));

    await waitFor(() =>
      expect(apiPatch).toHaveBeenCalledWith('/my/livestock/1/status', { listingStatus: 'INACTIVE' }),
    );
  });

  it('soft-deletes from the detail view after confirmation and returns to the list', async () => {
    apiDelete.mockResolvedValue(undefined);
    renderRoute('/profile/listings/1', <LivestockOwnerViewPage />);
    await screen.findByRole('heading', { name: 'Qoramol' });

    fireEvent.click(screen.getByRole('button', { name: /O‘chirish/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'O‘chirish' }));

    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith('/my/livestock/1'));
    expect(await screen.findByText('LIST ROUTE')).toBeInTheDocument();
  });
});

describe('LivestockEditPage', () => {
  it('populates the form and explains reapproval for an approved listing', async () => {
    renderRoute('/profile/listings/1/edit', <LivestockEditPage />);

    expect(await screen.findByLabelText(/Sarlavha/)).toHaveValue('Qoramol');
    expect(screen.getByRole('heading', { name: 'E’lonni tahrirlash' })).toBeInTheDocument();
    expect(screen.getAllByText(/qayta moderatsiyaga tushadi/).length).toBeGreaterThan(0);
  });

  it('submits changes through the update endpoint', async () => {
    apiPut.mockResolvedValue({ ...LISTING, title: 'Yangi sarlavha' });
    renderRoute('/profile/listings/1/edit', <LivestockEditPage />);
    const title = await screen.findByLabelText(/Sarlavha/);

    fireEvent.change(title, { target: { value: 'Yangi sarlavha' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));

    await waitFor(() => expect(apiPut).toHaveBeenCalledTimes(1));
    const [path, payload] = apiPut.mock.calls[0] as [string, Record<string, unknown>];
    expect(path).toBe('/my/livestock/1');
    expect(payload).toMatchObject({ title: 'Yangi sarlavha', currency: 'UZS' });
    expect(payload).not.toHaveProperty('ownerUserId');
    expect(payload).not.toHaveProperty('moderationStatus');
  });

  it('shows validation errors and does not submit invalid content', async () => {
    renderRoute('/profile/listings/1/edit', <LivestockEditPage />);
    const title = await screen.findByLabelText(/Sarlavha/);

    fireEvent.change(title, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));

    expect(await screen.findByText('Sarlavha kiritilishi shart')).toBeInTheDocument();
    expect(apiPut).not.toHaveBeenCalled();
  });
});
