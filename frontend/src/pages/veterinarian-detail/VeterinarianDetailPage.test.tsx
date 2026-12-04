import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Veterinarian } from '@/entities/veterinarian';
import { renderRoutes } from '@/shared/lib/test-utils';
import { VeterinarianDetailPage } from './VeterinarianDetailPage';

const apiGet = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>(
    '@/shared/api/apiClient',
  );
  return { ...actual, apiGet: (...args: unknown[]) => apiGet(...args) };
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

beforeEach(() => {
  apiGet.mockReset();
});

describe('VeterinarianDetailPage', () => {
  it('renders full public profile', async () => {
    apiGet.mockResolvedValue(VET);
    renderRoutes(<VeterinarianDetailPage />, `/veterinarians/${VET.id}`, '/veterinarians/:id');

    expect(await screen.findByRole('heading', { name: 'Sardor Rahimov' })).toBeInTheDocument();
    expect(screen.getByText('Dr. vet. med.')).toBeInTheDocument();
    expect(screen.getByText('Cattle')).toBeInTheDocument();
    expect(screen.getByText('8 yil')).toBeInTheDocument();
    expect(screen.getByText('Tashkent Veterinary Institute')).toBeInTheDocument();
    expect(screen.getByText('Experienced cattle veterinarian')).toBeInTheDocument();
    expect(screen.getByText(/Toshkent shahri/)).toBeInTheDocument();
    expect(screen.getAllByText('+998901234567').length).toBeGreaterThanOrEqual(1);
    expect(apiGet).toHaveBeenCalledWith(`/veterinarians/${VET.id}`);
  });

  it('shows not-found when profile is unavailable', async () => {
    apiGet.mockImplementation(() => Promise.reject(new Error('404')));
    renderRoutes(<VeterinarianDetailPage />, `/veterinarians/${VET.id}`, '/veterinarians/:id');
    expect(await screen.findByRole('heading', { name: 'Veterinar topilmadi' })).toBeInTheDocument();
  });
});
