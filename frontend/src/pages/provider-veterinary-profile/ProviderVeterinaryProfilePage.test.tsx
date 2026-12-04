import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VeterinaryProfile } from '@/entities/veterinarian';
import { ApiClientError } from '@/shared/api/apiClient';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { ProviderVeterinaryProfilePage } from './ProviderVeterinaryProfilePage';

const apiGet = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>(
    '@/shared/api/apiClient',
  );
  return { ...actual, apiGet: (...args: unknown[]) => apiGet(...args) };
});

function profile(overrides: Partial<VeterinaryProfile> = {}): VeterinaryProfile {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    providerUserId: '44444444-4444-4444-4444-444444444444',
    firstName: 'Sardor',
    lastName: 'Rahimov',
    professionalTitle: 'Dr. vet. med.',
    specialization: 'Cattle',
    experienceYears: 8,
    education: null,
    description: null,
    phone: '+998901234567',
    regionId: '22222222-2222-2222-2222-222222222222',
    districtId: '33333333-3333-3333-3333-333333333333',
    address: '12 Navoi street',
    approvalStatus: 'APPROVED',
    rejectionReason: null,
    createdAt: '2026-12-04T00:00:00Z',
    updatedAt: '2026-12-04T00:00:00Z',
    ...overrides,
  };
}

beforeEach(() => {
  apiGet.mockReset();
  apiGet.mockImplementation((path: string) => {
    if (path.includes('/districts')) return Promise.resolve([]);
    if (path.startsWith('/locations/regions')) return Promise.resolve([]);
    return Promise.resolve(profile());
  });
});

describe('ProviderVeterinaryProfilePage', () => {
  it('shows create mode when no profile exists', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path.startsWith('/provider/veterinary-profile/me')) {
        return Promise.reject(new ApiClientError(404, 'RESOURCE_NOT_FOUND', 'not found'));
      }
      return Promise.resolve([]);
    });
    renderWithProviders(<ProviderVeterinaryProfilePage />);
    expect(await screen.findByRole('heading', { name: 'Veterinar profili yaratish' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Profil yaratish' })).toBeInTheDocument();
  });

  it('shows edit mode with current approval status for existing profile', async () => {
    renderWithProviders(<ProviderVeterinaryProfilePage />);
    expect(await screen.findByRole('heading', { name: 'Veterinar profilini boshqarish' })).toBeInTheDocument();
    expect(screen.getByText('Tasdiqlangan')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Sardor')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Saqlash' })).toBeInTheDocument();
  });

  it('surfaces rejection reason for rejected profile', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path.startsWith('/provider/veterinary-profile/me')) {
        return Promise.resolve(profile({ approvalStatus: 'REJECTED', rejectionReason: 'hujjatlar yetarli emas' }));
      }
      return Promise.resolve([]);
    });
    renderWithProviders(<ProviderVeterinaryProfilePage />);
    expect(await screen.findByText(/hujjatlar yetarli emas/)).toBeInTheDocument();
    expect(screen.getByText('Rad etilgan')).toBeInTheDocument();
  });
});
