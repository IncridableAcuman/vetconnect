import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PharmacyModeration } from '@/entities/pharmacy';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { AdminPharmaciesPage } from './AdminPharmaciesPage';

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

const PENDING: PharmacyModeration = {
  id: '11111111-1111-1111-1111-111111111111',
  providerUserId: '44444444-4444-4444-4444-444444444444',
  name: 'Markaziy dorixona',
  description: 'Veterinariya dorixonasi',
  phone: '+998901234567',
  regionId: '22222222-2222-2222-2222-222222222222',
  districtId: '33333333-3333-3333-3333-333333333333',
  address: '12 Navoi street',
  workingHours: '09:00-21:00',
  approvalStatus: 'PENDING',
  rejectionReason: null,
  reviewedBy: null,
  reviewedAt: null,
  isOwnerBlocked: false,
  createdAt: '2026-12-04T00:00:00Z',
  updatedAt: '2026-12-04T00:00:00Z',
};

function pageOf(items: PharmacyModeration[]) {
  return {
    items,
    page: 0,
    size: 10,
    totalElements: items.length,
    totalPages: items.length ? 1 : 0,
    hasNext: false,
    hasPrevious: false,
  };
}

beforeEach(() => {
  apiGet.mockReset();
  apiPost.mockReset();
  apiGet.mockImplementation((path: string) => {
    if (path.startsWith('/admin/pharmacies/')) return Promise.resolve(PENDING);
    return Promise.resolve(pageOf([PENDING]));
  });
  apiPost.mockResolvedValue({ ...PENDING, approvalStatus: 'APPROVED' });
});

describe('AdminPharmaciesPage', () => {
  it('renders pending pharmacy branches', async () => {
    renderWithProviders(<AdminPharmaciesPage />);
    expect(await screen.findByText('Markaziy dorixona')).toBeInTheDocument();
    expect(screen.getAllByText('Kutilmoqda').length).toBeGreaterThanOrEqual(1);
  });

  it('filters by status including ALL', async () => {
    renderWithProviders(<AdminPharmaciesPage />);
    await screen.findByText('Markaziy dorixona');

    fireEvent.change(screen.getByLabelText('Holat'), {
      target: { value: 'APPROVED' },
    });
    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(expect.stringMatching(/status=APPROVED/));
    });

    fireEvent.change(screen.getByLabelText('Holat'), {
      target: { value: 'ALL' },
    });
    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(expect.stringMatching(/status=ALL/));
    });
  });

  it('shows branch moderation details', async () => {
    renderWithProviders(<AdminPharmaciesPage />);
    await screen.findByText('Markaziy dorixona');

    fireEvent.click(screen.getByRole('button', { name: 'Batafsil' }));

    expect(await screen.findByText('Provayder ID')).toBeInTheDocument();
    expect(screen.getByText(PENDING.providerUserId)).toBeInTheDocument();
    expect(screen.getByText('Tavsif')).toBeInTheDocument();
    expect(screen.getByText(PENDING.description!)).toBeInTheDocument();
  });

  it('approves a pending branch', async () => {
    renderWithProviders(<AdminPharmaciesPage />);
    await screen.findByText('Markaziy dorixona');
    fireEvent.click(screen.getByRole('button', { name: 'Batafsil' }));
    await screen.findByText('Provayder ID');

    fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
    const confirmDialog = await screen.findByRole('dialog', { name: /tasdiqlaysizmi/ });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Tasdiqlash' }));

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith(`/admin/pharmacies/${PENDING.id}/approve`);
    });
  });

  it('rejects only with a meaningful reason', async () => {
    renderWithProviders(<AdminPharmaciesPage />);
    await screen.findByText('Markaziy dorixona');
    fireEvent.click(screen.getByRole('button', { name: 'Batafsil' }));
    await screen.findByText('Provayder ID');

    fireEvent.click(screen.getByRole('button', { name: 'Rad etish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Rad etishni tasdiqlash' }));

    expect(await screen.findByText(/kamida 3 belgidan/)).toBeInTheDocument();
    expect(apiPost).not.toHaveBeenCalledWith(
      `/admin/pharmacies/${PENDING.id}/reject`,
      expect.anything(),
    );

    fireEvent.change(screen.getByLabelText(/Rad etish sababi/), {
      target: { value: 'litsenziya tasdiqlanmadi' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Rad etishni tasdiqlash' }));

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith(`/admin/pharmacies/${PENDING.id}/reject`, {
        reason: 'litsenziya tasdiqlanmadi',
      });
    });
  });

  it('shows empty state', async () => {
    apiGet.mockResolvedValue(pageOf([]));
    renderWithProviders(<AdminPharmaciesPage />);
    expect(await screen.findByText(/Ko'rib chiqiladigan filiallar yo'q/)).toBeInTheDocument();
  });
});
