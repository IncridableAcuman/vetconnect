import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VeterinaryModerationProfile } from '@/entities/veterinarian';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { AdminVeterinariansPage } from './AdminVeterinariansPage';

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

const PENDING: VeterinaryModerationProfile = {
  id: '11111111-1111-1111-1111-111111111111',
  providerUserId: '44444444-4444-4444-4444-444444444444',
  firstName: 'Sardor',
  lastName: 'Rahimov',
  professionalTitle: 'Dr. vet. med.',
  specialization: 'Cattle',
  experienceYears: 8,
  education: 'Tashkent Veterinary Institute',
  description: 'Experienced cattle veterinarian',
  phone: '+998901234567',
  regionId: '22222222-2222-2222-2222-222222222222',
  districtId: '33333333-3333-3333-3333-333333333333',
  address: '12 Navoi street',
  approvalStatus: 'PENDING',
  rejectionReason: null,
  reviewedBy: null,
  reviewedAt: null,
  ownerBlocked: false,
  createdAt: '2026-12-04T00:00:00Z',
  updatedAt: '2026-12-04T00:00:00Z',
};

function pageOf(items: VeterinaryModerationProfile[]) {
  return { items, page: 0, size: 10, totalElements: items.length, totalPages: items.length ? 1 : 0, hasNext: false, hasPrevious: false };
}

beforeEach(() => {
  apiGet.mockReset();
  apiPost.mockReset();
  apiGet.mockImplementation((path: string) => {
    if (path.startsWith('/admin/veterinarians/')) return Promise.resolve(PENDING);
    return Promise.resolve(pageOf([PENDING]));
  });
  apiPost.mockResolvedValue({ ...PENDING, approvalStatus: 'APPROVED' });
});

describe('AdminVeterinariansPage', () => {
  it('renders pending profiles', async () => {
    renderWithProviders(<AdminVeterinariansPage />);
    expect(await screen.findByText('Sardor Rahimov')).toBeInTheDocument();
    expect(screen.getAllByText('Kutilmoqda').length).toBeGreaterThanOrEqual(1);
  });

  it('filters by status', async () => {
    renderWithProviders(<AdminVeterinariansPage />);
    await screen.findByText('Sardor Rahimov');

    fireEvent.change(screen.getByLabelText('Holat'), { target: { value: 'APPROVED' } });

    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(expect.stringMatching(/status=APPROVED/));
    });
  });

  it('shows complete profile details', async () => {
    renderWithProviders(<AdminVeterinariansPage />);
    await screen.findByText('Sardor Rahimov');

    fireEvent.click(screen.getByRole('button', { name: 'Batafsil' }));

    expect(await screen.findByText('Provayder ID')).toBeInTheDocument();
    expect(screen.getByText(PENDING.providerUserId)).toBeInTheDocument();
    expect(screen.getByText('Tashkent Veterinary Institute')).toBeInTheDocument();
  });

  it('approve action calls admin approve endpoint', async () => {
    renderWithProviders(<AdminVeterinariansPage />);
    await screen.findByText('Sardor Rahimov');
    fireEvent.click(screen.getByRole('button', { name: 'Batafsil' }));
    await screen.findByText('Provayder ID');

    fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
    const confirmDialog = await screen.findByRole('dialog', { name: /tasdiqlaysizmi/ });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Tasdiqlash' }));

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith(`/admin/veterinarians/${PENDING.id}/approve`);
    });
  });

  it('reject requires a reason and calls reject endpoint', async () => {
    renderWithProviders(<AdminVeterinariansPage />);
    await screen.findByText('Sardor Rahimov');
    fireEvent.click(screen.getByRole('button', { name: 'Batafsil' }));
    await screen.findByText('Provayder ID');

    fireEvent.click(screen.getByRole('button', { name: 'Rad etish' }));

    const submit = screen.getByRole('button', { name: 'Rad etishni tasdiqlash' });
    // attempt with empty reason -> validation error, no API call
    fireEvent.click(submit);
    expect(await screen.findByText(/kamida 3 belgidan/)).toBeInTheDocument();
    expect(apiPost).not.toHaveBeenCalledWith(
      `/admin/veterinarians/${PENDING.id}/reject`, expect.anything(),
    );

    fireEvent.change(screen.getByLabelText(/Rad etish sababi/), {
      target: { value: 'hujjatlar yetarli emas' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Rad etishni tasdiqlash' }));

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith(`/admin/veterinarians/${PENDING.id}/reject`, {
        reason: 'hujjatlar yetarli emas',
      });
    });
  });

  it('shows empty state', async () => {
    apiGet.mockResolvedValue(pageOf([]));
    renderWithProviders(<AdminVeterinariansPage />);
    expect(await screen.findByText(/Ko'rib chiqiladigan profillar yo'q/)).toBeInTheDocument();
  });
});
