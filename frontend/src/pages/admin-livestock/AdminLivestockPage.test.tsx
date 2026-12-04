import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LivestockModeration } from '@/entities/livestock';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { AdminLivestockPage } from './AdminLivestockPage';

const apiGet = vi.fn(); const apiPost = vi.fn();
vi.mock('@/shared/api/apiClient', async () => { const a = await vi.importActual<typeof import('@/shared/api/apiClient')>('@/shared/api/apiClient'); return { ...a, apiGet: (...x: unknown[]) => apiGet(...x), apiPost: (...x: unknown[]) => apiPost(...x) }; });

const L: LivestockModeration = {
  id: '1', ownerUserId: 'o', title: 'Qoramol', description: 'd', livestockType: 'CATTLE', breed: null, gender: 'MALE',
  ageInMonths: null, weightKg: null, quantity: 1, price: 100, currency: 'UZS', regionId: 'r', districtId: 'd', address: null,
  contactPhone: '+998901234567', moderationStatus: 'PENDING', listingStatus: 'ACTIVE', rejectionReason: null,
  reviewedBy: null, reviewedAt: null, isOwnerBlocked: false, photos: [], createdAt: '2026-12-04T00:00:00Z', updatedAt: '2026-12-04T00:00:00Z',
};

function pageOf(items: LivestockModeration[]) { return { items, page: 0, size: 10, totalElements: items.length, totalPages: items.length ? 1 : 0, hasNext: false, hasPrevious: false }; }

beforeEach(() => { apiGet.mockReset(); apiPost.mockReset(); apiGet.mockImplementation((p: string) => p.startsWith('/admin/livestock/') ? Promise.resolve(L) : Promise.resolve(pageOf([L]))); apiPost.mockResolvedValue({ ...L, moderationStatus: 'APPROVED' }); });

describe('AdminLivestockPage', () => {
  it('renders pending + filter', async () => { renderWithProviders(<AdminLivestockPage />); expect(await screen.findByText('Qoramol')).toBeInTheDocument(); expect(screen.getAllByText('Kutilmoqda').length).toBeGreaterThanOrEqual(1); });
  it('approve', async () => { renderWithProviders(<AdminLivestockPage />); await screen.findByText('Qoramol'); fireEvent.click(screen.getByRole('button', { name: 'Batafsil' })); await screen.findByText('Egasi ID'); fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' })); await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/admin/livestock/1/approve')); });
  it('reject requires reason', async () => { renderWithProviders(<AdminLivestockPage />); await screen.findByText('Qoramol'); fireEvent.click(screen.getByRole('button', { name: 'Batafsil' })); await screen.findByText('Egasi ID'); fireEvent.click(screen.getByRole('button', { name: 'Rad etish' })); fireEvent.click(screen.getByRole('button', { name: 'Rad etishni tasdiqlash' })); expect(await screen.findByText(/kamida 3 belgidan/)).toBeInTheDocument(); });
});
