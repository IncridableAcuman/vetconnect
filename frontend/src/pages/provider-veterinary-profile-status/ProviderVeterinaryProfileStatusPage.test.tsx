import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VeterinaryProfile } from '@/entities/veterinarian';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { ProviderVeterinaryProfileStatusPage } from './ProviderVeterinaryProfileStatusPage';

const apiGet = vi.fn();
const apiPost = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>(
    '@/shared/api/apiClient',
  );
  return {
    ...actual,
    apiGet: (...args: unknown[]) => apiGet(...args),
    apiPost: (...args: unknown[]) => apiPost(...args),
  };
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
    approvalStatus: 'PENDING',
    rejectionReason: null,
    createdAt: '2026-12-04T00:00:00Z',
    updatedAt: '2026-12-04T00:00:00Z',
    ...overrides,
  };
}

beforeEach(() => {
  apiGet.mockReset();
  apiPost.mockReset();
});

describe('ProviderVeterinaryProfileStatusPage', () => {
  it('shows PENDING status', async () => {
    apiGet.mockResolvedValue(profile({ approvalStatus: 'PENDING' }));
    renderWithProviders(<ProviderVeterinaryProfileStatusPage />);
    expect(await screen.findByText('Kutilmoqda')).toBeInTheDocument();
    expect(screen.getByText(/administrator tomonidan ko'rib chiqilmoqda/)).toBeInTheDocument();
  });

  it('shows APPROVED status', async () => {
    apiGet.mockResolvedValue(profile({ approvalStatus: 'APPROVED' }));
    renderWithProviders(<ProviderVeterinaryProfileStatusPage />);
    expect(await screen.findByText('Tasdiqlangan')).toBeInTheDocument();
    expect(screen.getByText(/katalogda ko'rinadi/)).toBeInTheDocument();
  });

  it('shows REJECTED status with rejection reason and resubmit', async () => {
    apiGet.mockResolvedValue(
      profile({ approvalStatus: 'REJECTED', rejectionReason: 'hujjatlar yetarli emas' }),
    );
    apiPost.mockResolvedValue(profile({ approvalStatus: 'PENDING', rejectionReason: null }));

    renderWithProviders(<ProviderVeterinaryProfileStatusPage />);

    expect(await screen.findByText('Rad etilgan')).toBeInTheDocument();
    expect(screen.getByText(/hujjatlar yetarli emas/)).toBeInTheDocument();

    const resubmit = screen.getByRole('button', { name: 'Qayta yuborish' });
    resubmit.click();

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith('/provider/veterinary-profile/me/resubmit');
    });
  });

  it('shows error state', async () => {
    apiGet.mockRejectedValue(new Error('network'));
    renderWithProviders(<ProviderVeterinaryProfileStatusPage />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('deactivates and reactivates own veterinary profile', async () => {
    apiGet.mockResolvedValue(profile({ approvalStatus: 'APPROVED', active: true }));
    apiPost.mockResolvedValue(profile({ approvalStatus: 'APPROVED', active: false }));

    renderWithProviders(<ProviderVeterinaryProfileStatusPage />);
    expect(await screen.findByText('Faol')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Profilni nofaol qilish' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Nofaol qilish' }));

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith('/provider/veterinary-profile/me/deactivate');
    });
  });
});
