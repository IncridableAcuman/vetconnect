import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Livestock } from '@/entities/livestock';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { LivestockPage } from './LivestockPage';

const apiGet = vi.fn();
vi.mock('@/shared/api/apiClient', async () => { const a = await vi.importActual<typeof import('@/shared/api/apiClient')>('@/shared/api/apiClient'); return { ...a, apiGet: (...x: unknown[]) => apiGet(...x) }; });

const L: Livestock = {
  id: '1', title: 'Qoramol', description: 'Sog\'lom qoramol', livestockType: 'CATTLE', breed: 'Holstein', gender: 'FEMALE',
  ageInMonths: 24, weightKg: null, quantity: 1, price: 1000000, currency: 'UZS', regionId: 'r', regionNameUz: 'Toshkent',
  districtId: 'd', districtNameUz: 'Toshkent shahri', address: '12 Navoi', contactPhone: '+998901234567', listingStatus: 'ACTIVE',
  photos: [], createdAt: '2026-12-04T00:00:00Z', updatedAt: '2026-12-04T00:00:00Z',
};

function pageOf(items: Livestock[]) { return { items, page: 0, size: 12, totalElements: items.length, totalPages: items.length ? 1 : 0, hasNext: false, hasPrevious: false }; }

beforeEach(() => {
  apiGet.mockReset();
  apiGet.mockImplementation((p: string) => {
    if (p.includes('/districts')) return Promise.resolve([]);
    if (p.startsWith('/locations/regions')) return Promise.resolve([{ id: 'r', code: 'UZ', nameUz: 'Toshkent', nameRu: null }]);
    if (p.startsWith('/livestock')) return Promise.resolve(pageOf([L]));
    return Promise.resolve([]);
  });
});

describe('LivestockPage', () => {
  it('renders listing cards', async () => {
    renderWithProviders(<LivestockPage />);
    expect(await screen.findByRole('link', { name: "Ko'rish" })).toHaveAttribute('href', '/livestock/1');
    expect(screen.getByRole('heading', { name: 'Qoramol' })).toBeInTheDocument();
    expect(screen.getAllByText((c) => /1.*000.*000/.test(c)).length).toBeGreaterThanOrEqual(1);
  });
  it('loading state', () => { apiGet.mockImplementation(() => new Promise(() => {})); renderWithProviders(<LivestockPage />); expect(screen.getAllByRole('status')[0]).toHaveTextContent('Yuklanmoqda…'); });
  it('empty state', async () => { apiGet.mockImplementation((p: string) => p.startsWith('/livestock') ? Promise.resolve(pageOf([])) : Promise.resolve([])); renderWithProviders(<LivestockPage />); expect(await screen.findByText(/Hech qanday e'lon topilmadi/)).toBeInTheDocument(); });
  it('error state', async () => { apiGet.mockImplementation((p: string) => p.startsWith('/livestock') ? Promise.reject(new Error('x')) : Promise.resolve([])); renderWithProviders(<LivestockPage />); expect(await screen.findByRole('alert')).toHaveTextContent(/xatolik/); });
  it('filter sends type', async () => { renderWithProviders(<LivestockPage />); await screen.findByText('Qoramol'); fireEvent.change(screen.getByLabelText('Chorva turi'), { target: { value: 'SHEEP' } }); await waitFor(() => expect(apiGet).toHaveBeenCalledWith(expect.stringMatching(/livestockType=SHEEP/))); });
});
