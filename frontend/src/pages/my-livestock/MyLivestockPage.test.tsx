import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LivestockOwner } from '@/entities/livestock';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { MyLivestockPage } from './MyLivestockPage';

const apiGet = vi.fn(); const apiPost = vi.fn(); const apiPatch = vi.fn();
vi.mock('@/shared/api/apiClient', async () => { const a = await vi.importActual<typeof import('@/shared/api/apiClient')>('@/shared/api/apiClient'); return { ...a, apiGet: (...x: unknown[]) => apiGet(...x), apiPost: (...x: unknown[]) => apiPost(...x), apiPatch: (...x: unknown[]) => apiPatch(...x) }; });
vi.mock('@/app/providers/AuthProvider', () => ({ useAuth: () => ({ user: { phoneNumber: '+998901234567' }, status: 'authenticated' }) }));

const L: LivestockOwner = {
  id: '1', ownerUserId: 'o', title: 'Qoramol', description: 'd', livestockType: 'CATTLE', breed: null, gender: 'MALE',
  ageInMonths: null, weightKg: null, quantity: 1, price: 100, currency: 'UZS', regionId: 'r', districtId: 'd', address: null,
  contactPhone: '+998901234567', moderationStatus: 'REJECTED', listingStatus: 'ACTIVE', rejectionReason: 'litsenziya yo\'q',
  photos: [], createdAt: '2026-12-04T00:00:00Z', updatedAt: '2026-12-04T00:00:00Z',
};

const page = { items: [L], page: 0, size: 50, totalElements: 1, totalPages: 1, hasNext: false, hasPrevious: false };

beforeEach(() => {
  apiGet.mockReset(); apiPost.mockReset(); apiPatch.mockReset();
  apiGet.mockImplementation((path: string) => {
    if (path === '/locations/regions') return Promise.resolve([]);
    return Promise.resolve(page);
  });
});

describe('MyLivestockPage', () => {
  it('lists owned listings with status + rejection + resubmit', async () => {
    renderWithProviders(<MyLivestockPage />);
    expect(await screen.findByText('Qoramol')).toBeInTheDocument();
    expect(screen.getByText('Rad etilgan')).toBeInTheDocument();
    expect(screen.getByText(/litsenziya yo'q/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Qayta yuborish' })).toBeInTheDocument();
  });
  it('empty', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path === '/locations/regions') return Promise.resolve([]);
      return Promise.resolve({ items: [], page: 0, size: 50, totalElements: 0, totalPages: 0, hasNext: false, hasPrevious: false });
    });
    renderWithProviders(<MyLivestockPage />);
    expect(await screen.findByText(/Hozircha e'lonlar yo'q/)).toBeInTheDocument();
  });
  it('opens the full-page creation workspace and returns without changes', async () => {
    renderWithProviders(<MyLivestockPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Yangi e’lon/ }));
    expect(screen.getByRole('heading', { name: 'Yangi chorva e’loni' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Ortga qaytish/ }));
    expect(await screen.findByRole('heading', { name: /Mening e.lonlarim/ })).toBeInTheDocument();
  });
});
