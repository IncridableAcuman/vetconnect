import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pharmacy } from '@/entities/pharmacy';
import { renderRoutes } from '@/shared/lib/test-utils';
import { PharmacyDetailPage } from './PharmacyDetailPage';

const apiGet = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>(
    '@/shared/api/apiClient',
  );
  return { ...actual, apiGet: (...args: unknown[]) => apiGet(...args) };
});

const PHARMACY: Pharmacy = {
  id: '11111111-1111-1111-1111-111111111111',
  name: 'Markaziy veterinariya dorixonasi',
  description: 'Keng assortimentdagi veterinariya dorixonasi',
  phone: '+998901234567',
  regionId: '22222222-2222-2222-2222-222222222222',
  regionNameUz: 'Toshkent',
  districtId: '33333333-3333-3333-3333-333333333333',
  districtNameUz: 'Toshkent shahri',
  address: '12 Navoi street',
  workingHours: '09:00-21:00',
};

beforeEach(() => {
  apiGet.mockReset();
  apiGet.mockResolvedValue(PHARMACY);
});

describe('PharmacyDetailPage', () => {
  it('renders pharmacy details, location and contact', async () => {
    renderRoutes(<PharmacyDetailPage />, `/pharmacies/${PHARMACY.id}`, '/pharmacies/:id');

    expect(await screen.findByRole('heading', { name: PHARMACY.name })).toBeInTheDocument();
    expect(screen.getByText(PHARMACY.description!)).toBeInTheDocument();
    expect(screen.getByText('+998901234567')).toBeInTheDocument();
    expect(screen.getByText('09:00-21:00')).toBeInTheDocument();
    expect(screen.getByText('Toshkent')).toBeInTheDocument();
    expect(screen.getByText('Toshkent shahri')).toBeInTheDocument();
    expect(screen.getByText(/12 Navoi street/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Bog'lanish/ })).toHaveAttribute(
      'href',
      'tel:+998901234567',
    );
    expect(apiGet).toHaveBeenCalledWith(`/pharmacies/${PHARMACY.id}`);
  });

  it('shows not-found state', async () => {
    apiGet.mockRejectedValue(new Error('not found'));
    renderRoutes(<PharmacyDetailPage />, `/pharmacies/${PHARMACY.id}`, '/pharmacies/:id');

    expect(await screen.findByRole('heading', { name: 'Dorixona topilmadi' })).toBeInTheDocument();
  });
});
