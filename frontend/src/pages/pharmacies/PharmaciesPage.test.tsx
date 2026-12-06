import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pharmacy } from '@/entities/pharmacy';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { PharmaciesPage } from './PharmaciesPage';

const apiGet = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>(
    '@/shared/api/apiClient',
  );
  return {
    ...actual,
    apiGet: (...args: unknown[]) => apiGet(...args),
  };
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

const REGIONS = [
  { id: PHARMACY.regionId, code: 'UZ-TK', nameUz: 'Toshkent', nameRu: null },
];
const DISTRICTS = [
  {
    id: PHARMACY.districtId,
    regionId: PHARMACY.regionId,
    code: 'TK',
    nameUz: 'Toshkent shahri',
    nameRu: null,
  },
];

function pageOf(items: Pharmacy[]) {
  return {
    items,
    page: 0,
    size: 12,
    totalElements: items.length,
    totalPages: items.length ? 1 : 0,
    hasNext: false,
    hasPrevious: false,
  };
}

beforeEach(() => {
  apiGet.mockReset();
  apiGet.mockImplementation((path: string) => {
    if (path.startsWith('/locations/regions') && path.includes('/districts')) {
      return Promise.resolve(DISTRICTS);
    }
    if (path.startsWith('/locations/regions')) return Promise.resolve(REGIONS);
    if (path.startsWith('/pharmacies')) return Promise.resolve(pageOf([PHARMACY]));
    return Promise.resolve([]);
  });
});

describe('PharmaciesPage', () => {
  it('renders pharmacy cards with contact, location and working hours', async () => {
    renderWithProviders(<PharmaciesPage />);

    expect(await screen.findByText(PHARMACY.name)).toBeInTheDocument();
    expect(screen.getByText(PHARMACY.description!)).toBeInTheDocument();
    expect(screen.getByText(/Toshkent shahri/)).toBeInTheDocument();
    expect(screen.getByText('+998901234567')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "Ko'rish" })).toHaveAttribute(
      'href',
      `/pharmacies/${PHARMACY.id}`,
    );
  });

  it('shows loading state', () => {
    apiGet.mockImplementation(() => new Promise(() => {}));
    renderWithProviders(<PharmaciesPage />);
    expect(screen.getByRole('status')).toHaveTextContent('Yuklanmoqda…');
  });

  it('shows empty state when no pharmacies match', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path.startsWith('/pharmacies')) return Promise.resolve(pageOf([]));
      return Promise.resolve([]);
    });
    renderWithProviders(<PharmaciesPage />);
    expect(await screen.findByText(/Hozircha dorixonalar topilmadi/)).toBeInTheDocument();
  });

  it('shows error state with retry', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path.startsWith('/pharmacies')) return Promise.reject(new Error('boom'));
      return Promise.resolve([]);
    });
    renderWithProviders(<PharmaciesPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/xatolik/);
    expect(screen.getByRole('button', { name: 'Qayta urinish' })).toBeInTheDocument();
  });

  it('sends name search to the API', async () => {
    renderWithProviders(<PharmaciesPage />);
    await screen.findByText(PHARMACY.name);

    fireEvent.change(screen.getByLabelText('Dorixona nomi'), {
      target: { value: 'Markaziy' },
    });

    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(expect.stringMatching(/name=Markaziy/));
    });
  });

  it('sends region and district filters', async () => {
    renderWithProviders(<PharmaciesPage />);
    await screen.findByText(PHARMACY.name);

    fireEvent.change(screen.getByLabelText('Viloyat'), {
      target: { value: PHARMACY.regionId },
    });
    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(
        expect.stringMatching(new RegExp(`regionId=${PHARMACY.regionId}`)),
      );
    });

    const district = await screen.findByText('Toshkent shahri', { selector: 'option' });
    fireEvent.change(screen.getByLabelText('Tuman'), {
      target: { value: (district as HTMLOptionElement).value },
    });
    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(
        expect.stringMatching(new RegExp(`districtId=${PHARMACY.districtId}`)),
      );
    });
  });
});
