import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Veterinarian } from '@/entities/veterinarian';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { VeterinariansPage } from './VeterinariansPage';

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

const VET: Veterinarian = {
  id: '11111111-1111-1111-1111-111111111111',
  firstName: 'Sardor',
  lastName: 'Rahimov',
  professionalTitle: 'Dr. vet. med.',
  specialization: 'Cattle',
  experienceYears: 8,
  education: 'Tashkent Veterinary Institute',
  description: 'Experienced cattle veterinarian',
  phone: '+998901234567',
  regionId: '22222222-2222-2222-2222-222222222222',
  regionNameUz: 'Toshkent',
  districtId: '33333333-3333-3333-3333-333333333333',
  districtNameUz: 'Toshkent shahri',
  address: '12 Navoi street',
};

const REGIONS = [{ id: VET.regionId, code: 'UZ-TK', nameUz: 'Toshkent', nameRu: null }];
const DISTRICTS = [{ id: VET.districtId, regionId: VET.regionId, code: 'TK', nameUz: 'Toshkent shahri', nameRu: null }];

function pageOf(items: Veterinarian[]) {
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
    if (path.startsWith('/veterinarians')) return Promise.resolve(pageOf([VET]));
    return Promise.resolve([]);
  });
});

describe('VeterinariansPage', () => {
  it('renders veterinarian cards with contact and location', async () => {
    renderWithProviders(<VeterinariansPage />);

    expect(await screen.findByText('Sardor Rahimov')).toBeInTheDocument();
    expect(screen.getByText('Dr. vet. med.')).toBeInTheDocument();
    expect(screen.getByText(/Toshkent shahri/)).toBeInTheDocument();
    expect(screen.getByText('+998901234567')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Batafsil' })).toHaveAttribute(
      'href',
      `/veterinarians/${VET.id}`,
    );
  });

  it('shows loading state', () => {
    apiGet.mockImplementation(() => new Promise(() => {}));
    renderWithProviders(<VeterinariansPage />);
    expect(screen.getByRole('status')).toHaveTextContent('Yuklanmoqda…');
  });

  it('shows empty state when no veterinarians match', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path.startsWith('/veterinarians')) return Promise.resolve(pageOf([]));
      return Promise.resolve([]);
    });
    renderWithProviders(<VeterinariansPage />);
    expect(await screen.findByText(/Veterinarlar topilmadi/)).toBeInTheDocument();
  });

  it('shows error state with retry', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path.startsWith('/veterinarians')) return Promise.reject(new Error('boom'));
      return Promise.resolve([]);
    });
    renderWithProviders(<VeterinariansPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/xatolik/);
    expect(screen.getByRole('button', { name: 'Qayta urinish' })).toBeInTheDocument();
  });

  it('sends name search to the API', async () => {
    renderWithProviders(<VeterinariansPage />);
    await screen.findByText('Sardor Rahimov');

    fireEvent.change(screen.getByLabelText('Ism yoki familiya'), { target: { value: 'Sardor' } });

    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(expect.stringMatching(/name=Sardor/));
    });
  });

  it('sends specialization filter', async () => {
    renderWithProviders(<VeterinariansPage />);
    await screen.findByText('Sardor Rahimov');

    fireEvent.change(screen.getByLabelText('Mutaxassislik'), { target: { value: 'Poultry' } });

    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(expect.stringMatching(/specialization=Poultry/));
    });
  });

  it('sends region and district filters', async () => {
    renderWithProviders(<VeterinariansPage />);
    await screen.findByText('Sardor Rahimov');

    fireEvent.change(screen.getByLabelText('Viloyat'), { target: { value: VET.regionId } });
    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`regionId=${VET.regionId}`)));
    });

    // district options load for the selected region
    const district = await screen.findByText('Toshkent shahri', { selector: 'option' });
    fireEvent.change(screen.getByLabelText('Tuman'), { target: { value: (district as HTMLOptionElement).value } });
    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`districtId=${VET.districtId}`)));
    });
  });

  it('sends minimum experience filter', async () => {
    renderWithProviders(<VeterinariansPage />);
    await screen.findByText('Sardor Rahimov');

    fireEvent.change(screen.getByLabelText('Min. tajriba (yil)'), { target: { value: '5' } });

    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(expect.stringMatching(/minExperience=5/));
    });
  });

  it('renders premium hero section with badge and heading', async () => {
    renderWithProviders(<VeterinariansPage />);
    await screen.findByText('Sardor Rahimov');

    expect(screen.getByText('Ishonchli professional tarmoq')).toBeInTheDocument();
    expect(screen.getByText('Veterinariya mutaxassislari')).toBeInTheDocument();
    expect(
      screen.getByText(/Hayvonlaringiz salomatligi uchun/),
    ).toBeInTheDocument();
    expect(screen.getByText('Tasdiqlangan mutaxassislar')).toBeInTheDocument();
    expect(screen.getByText('Tez topish')).toBeInTheDocument();
    expect(screen.getByText('Professional yordam')).toBeInTheDocument();
  });

  it('displays result count based on API response', async () => {
    renderWithProviders(<VeterinariansPage />);
    await screen.findByText('Sardor Rahimov');

    expect(screen.getByText(/1 ta mutaxassis topildi/)).toBeInTheDocument();
  });

  it('renders pagination controls', async () => {
    renderWithProviders(<VeterinariansPage />);
    await screen.findByText('Sardor Rahimov');

    expect(screen.getByRole('button', { name: 'Oldingi' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keyingi' })).toBeInTheDocument();
    expect(screen.getByText(/1 \/ 1/)).toBeInTheDocument();
  });

  it('shows experience years on each card', async () => {
    renderWithProviders(<VeterinariansPage />);
    await screen.findByText('Sardor Rahimov');

    expect(screen.getByText('8 yil tajriba')).toBeInTheDocument();
  });

  it('shows active filters indicator when filters are applied', async () => {
    renderWithProviders(<VeterinariansPage />);
    await screen.findByText('Sardor Rahimov');

    fireEvent.change(screen.getByLabelText('Mutaxassislik'), { target: { value: 'Poultry' } });
    await waitFor(() => {
      expect(screen.getByText(/1 faol filtr/)).toBeInTheDocument();
    });
  });
});
