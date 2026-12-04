import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Livestock } from '@/entities/livestock';
import { renderRoutes } from '@/shared/lib/test-utils';
import { LivestockDetailPage } from './LivestockDetailPage';

const apiGet = vi.fn();
vi.mock('@/shared/api/apiClient', async () => { const a = await vi.importActual<typeof import('@/shared/api/apiClient')>('@/shared/api/apiClient'); return { ...a, apiGet: (...x: unknown[]) => apiGet(...x) }; });

const L: Livestock = {
  id: '1', title: 'Qoramol', description: 'Sog\'lom', livestockType: 'CATTLE', breed: 'Holstein', gender: 'FEMALE',
  ageInMonths: 24, weightKg: 400, quantity: 2, price: 1000000, currency: 'UZS', regionId: 'r', regionNameUz: 'Toshkent',
  districtId: 'd', districtNameUz: 'Toshkent shahri', address: '12 Navoi', contactPhone: '+998901234567', listingStatus: 'ACTIVE',
  photos: [{ id: 'p1', url: '/api/v1/livestock/1/photos/p1', displayOrder: 0, primary: true }],
  createdAt: '2026-12-04T00:00:00Z', updatedAt: '2026-12-04T00:00:00Z',
};

beforeEach(() => { apiGet.mockReset(); apiGet.mockResolvedValue(L); });

describe('LivestockDetailPage', () => {
  it('renders details + photos + contact', async () => {
    renderRoutes(<LivestockDetailPage />, '/livestock/1', '/livestock/:id');
    expect(await screen.findByRole('heading', { name: 'Qoramol' })).toBeInTheDocument();
    expect(screen.getByText(/Toshkent shahri/)).toBeInTheDocument();
    expect(screen.getByText(/12 Navoi/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Bog'lanish/ })).toHaveAttribute('href', 'tel:+998901234567');
  });
  it('not found', async () => { apiGet.mockRejectedValue(new Error('x')); renderRoutes(<LivestockDetailPage />, '/livestock/1', '/livestock/:id'); expect(await screen.findByRole('heading', { name: /topilmadi/ })).toBeInTheDocument(); });
});
