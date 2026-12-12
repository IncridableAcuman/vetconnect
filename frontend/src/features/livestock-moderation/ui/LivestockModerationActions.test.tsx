import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/shared/lib/test-utils';
import type { LivestockApprovalStatus } from '@/entities/livestock';
import { LivestockModerationActions } from './LivestockModerationActions';

const apiPost = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>(
    '@/shared/api/apiClient',
  );
  return {
    ...actual,
    apiPost: (...args: unknown[]) => apiPost(...args),
  };
});

const LISTING_ID = '77777777-7777-7777-7777-777777777777';

function renderActions(moderationStatus: LivestockApprovalStatus) {
  return renderWithProviders(
    <LivestockModerationActions listingId={LISTING_ID} moderationStatus={moderationStatus} />,
  );
}

beforeEach(() => {
  apiPost.mockReset();
  apiPost.mockResolvedValue({ id: LISTING_ID, moderationStatus: 'APPROVED' });
});

describe('LivestockModerationActions', () => {
  it('shows approve and reject for a PENDING listing', () => {
    renderActions('PENDING');

    expect(screen.getByRole('button', { name: 'Tasdiqlash' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rad etish' })).toBeInTheDocument();
  });

  it('hides approve but keeps reject for an APPROVED listing', () => {
    renderActions('APPROVED');

    expect(screen.queryByRole('button', { name: 'Tasdiqlash' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rad etish' })).toBeInTheDocument();
  });

  it('shows no admin action for a REJECTED listing', () => {
    renderActions('REJECTED');

    expect(screen.queryByRole('button', { name: 'Tasdiqlash' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rad etish' })).not.toBeInTheDocument();
    expect(screen.getByText(/moderatsiya amallari mavjud emas/)).toBeInTheDocument();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('approves a PENDING listing after confirmation', async () => {
    renderActions('PENDING');

    fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tasdiqlash' }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(`/admin/livestock/${LISTING_ID}/approve`),
    );
    expect(await screen.findByText('E’lon tasdiqlandi.')).toBeInTheDocument();
  });
});
