import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PharmacyBranch } from '@/entities/pharmacy';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { ProviderPharmaciesPage } from './ProviderPharmaciesPage';

const apiGet = vi.fn();
const apiPost = vi.fn();
const apiPut = vi.fn();
const apiDelete = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>(
    '@/shared/api/apiClient',
  );
  return {
    ...actual,
    apiGet: (...args: unknown[]) => apiGet(...args),
    apiPost: (...args: unknown[]) => apiPost(...args),
    apiPut: (...args: unknown[]) => apiPut(...args),
    apiDelete: (...args: unknown[]) => apiDelete(...args),
  };
});

const REGION_ID = '22222222-2222-2222-2222-222222222222';
const DISTRICT_ID = '33333333-3333-3333-3333-333333333333';

const PENDING: PharmacyBranch = {
  id: '11111111-1111-1111-1111-111111111111',
  providerUserId: '44444444-4444-4444-4444-444444444444',
  name: 'Markaziy dorixona',
  description: 'Veterinariya dorixonasi',
  phone: '+998901234567',
  regionId: REGION_ID,
  districtId: DISTRICT_ID,
  address: '12 Navoi street',
  workingHours: '09:00-21:00',
  approvalStatus: 'PENDING',
  rejectionReason: null,
  createdAt: '2026-12-04T00:00:00Z',
  updatedAt: '2026-12-04T00:00:00Z',
};

const REJECTED: PharmacyBranch = {
  ...PENDING,
  id: '55555555-5555-5555-5555-555555555555',
  name: 'Yunusobod filiali',
  approvalStatus: 'REJECTED',
  rejectionReason: 'litsenziya tasdiqlanmadi',
};

const REGIONS = [{ id: REGION_ID, code: 'UZ-TK', nameUz: 'Toshkent', nameRu: null }];
const DISTRICTS = [
  { id: DISTRICT_ID, regionId: REGION_ID, code: 'TK', nameUz: 'Toshkent shahri', nameRu: null },
];

function pageOf(items: PharmacyBranch[]) {
  return {
    items,
    page: 0,
    size: 50,
    totalElements: items.length,
    totalPages: items.length ? 1 : 0,
    hasNext: false,
    hasPrevious: false,
  };
}

beforeEach(() => {
  apiGet.mockReset();
  apiPost.mockReset();
  apiPut.mockReset();

  apiGet.mockImplementation((path: string) => {
    if (path.startsWith('/locations/regions') && path.includes('/districts')) {
      return Promise.resolve(DISTRICTS);
    }
    if (path.startsWith('/locations/regions')) return Promise.resolve(REGIONS);
    if (path.startsWith('/provider/pharmacies')) {
      return Promise.resolve(pageOf([PENDING, REJECTED]));
    }
    return Promise.resolve([]);
  });
  apiPost.mockImplementation((path: string) => {
    if (path.endsWith('/resubmit')) {
      return Promise.resolve({ ...REJECTED, approvalStatus: 'PENDING', rejectionReason: null });
    }
    return Promise.resolve(PENDING);
  });
  apiPut.mockResolvedValue({ ...PENDING, name: 'Yangilangan dorixona' });
});

describe('ProviderPharmaciesPage', () => {
  it('lists owned branches with moderation status and counts', async () => {
    renderWithProviders(<ProviderPharmaciesPage />);

    expect(await screen.findByText('Markaziy dorixona')).toBeInTheDocument();
    expect(screen.getByText('Yunusobod filiali')).toBeInTheDocument();
    expect(screen.getAllByText('Kutilmoqda').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Rad etilgan').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/litsenziya tasdiqlanmadi/)).toBeInTheDocument();
    expect(screen.getByText('Jami filiallar')).toBeInTheDocument();
  });

  it('resubmits a rejected branch', async () => {
    renderWithProviders(<ProviderPharmaciesPage />);
    await screen.findByText('Yunusobod filiali');

    fireEvent.click(screen.getByRole('button', { name: 'Qayta yuborish' }));

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith(`/provider/pharmacies/${REJECTED.id}/resubmit`);
    });
  });

  it('creates a new branch', async () => {
    renderWithProviders(<ProviderPharmaciesPage />);
    await screen.findByText('Markaziy dorixona');

    fireEvent.click(screen.getByRole('button', { name: 'Filial yaratish' }));

    fireEvent.change(screen.getByLabelText('Dorixona nomi'), {
      target: { value: 'Yangi filial' },
    });
    fireEvent.change(screen.getByLabelText('Telefon'), {
      target: { value: '+998901112233' },
    });
    fireEvent.change(screen.getByLabelText('Ish vaqti'), {
      target: { value: '08:00-20:00' },
    });
    const regionOption = await screen.findByText('Toshkent', { selector: 'option' });
    fireEvent.change(screen.getByLabelText('Viloyat'), {
      target: { value: (regionOption as HTMLOptionElement).value },
    });

    const district = await screen.findByText('Toshkent shahri', { selector: 'option' });
    fireEvent.change(screen.getByLabelText('Tuman'), {
      target: { value: (district as HTMLOptionElement).value },
    });
    fireEvent.change(screen.getByLabelText('Manzil'), {
      target: { value: '5 Amir Temur street' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Filial yaratish' }));

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith('/provider/pharmacies', {
        name: 'Yangi filial',
        description: undefined,
        phone: '+998901112233',
        regionId: REGION_ID,
        districtId: DISTRICT_ID,
        address: '5 Amir Temur street',
        workingHours: '08:00-20:00',
      });
    });
  });

  it('edits an existing branch', async () => {
    renderWithProviders(<ProviderPharmaciesPage />);
    await screen.findByText('Markaziy dorixona');

    fireEvent.click(screen.getAllByRole('button', { name: 'Tahrirlash' })[0]!);

    fireEvent.change(await screen.findByLabelText('Dorixona nomi'), {
      target: { value: 'Yangilangan dorixona' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));

    await waitFor(() => {
      expect(apiPut).toHaveBeenCalledWith(
        `/provider/pharmacies/${PENDING.id}`,
        expect.objectContaining({ name: 'Yangilangan dorixona' }),
      );
    });
  });

  it('deactivates and soft-deletes own branch', async () => {
    apiPost.mockResolvedValue({ ...PENDING, active: false });
    apiDelete.mockResolvedValue(undefined);

    renderWithProviders(<ProviderPharmaciesPage />);
    await screen.findByText('Markaziy dorixona');

    expect(screen.getAllByText('Faol').length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getAllByRole('button', { name: 'Nofaol qilish' })[0]!);

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith(`/provider/pharmacies/${PENDING.id}/deactivate`);
    });

    fireEvent.click(screen.getAllByRole('button', { name: 'O‘chirish' })[0]!);
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'O‘chirish' }));

    await waitFor(() => {
      expect(apiDelete).toHaveBeenCalledWith(`/provider/pharmacies/${PENDING.id}`);
    });
  });
});
