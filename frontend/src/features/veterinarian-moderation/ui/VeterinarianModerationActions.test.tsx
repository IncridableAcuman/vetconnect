import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '@/shared/api/apiClient';
import { renderWithProviders } from '@/shared/lib/test-utils';
import type { ApprovalStatus } from '@/entities/veterinarian';
import { VeterinarianModerationActions } from './VeterinarianModerationActions';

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

const PROFILE_ID = '55555555-5555-5555-5555-555555555555';

function renderActions(approvalStatus: ApprovalStatus) {
  return renderWithProviders(
    <VeterinarianModerationActions profileId={PROFILE_ID} approvalStatus={approvalStatus} />,
  );
}

function approveThroughDialog() {
  fireEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
  const dialog = screen.getByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tasdiqlash' }));
  return dialog;
}

beforeEach(() => {
  apiPost.mockReset();
  apiPost.mockResolvedValue({ id: PROFILE_ID, approvalStatus: 'APPROVED' });
});

describe('VeterinarianModerationActions', () => {
  it('shows approve and reject for a PENDING profile', () => {
    renderActions('PENDING');

    expect(screen.getByRole('button', { name: 'Tasdiqlash' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rad etish' })).toBeInTheDocument();
  });

  it('hides approve but keeps reject for an APPROVED profile', () => {
    renderActions('APPROVED');

    expect(screen.queryByRole('button', { name: 'Tasdiqlash' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rad etish' })).toBeInTheDocument();
  });

  it('shows no admin action for a REJECTED profile', () => {
    renderActions('REJECTED');

    expect(screen.queryByRole('button', { name: 'Tasdiqlash' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rad etish' })).not.toBeInTheDocument();
    expect(screen.getByText(/moderatsiya amallari mavjud emas/)).toBeInTheDocument();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('approves a PENDING profile after confirmation', async () => {
    renderActions('PENDING');

    approveThroughDialog();

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(`/admin/veterinarians/${PROFILE_ID}/approve`),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('rejects with a trimmed reason', async () => {
    renderActions('PENDING');

    fireEvent.click(screen.getByRole('button', { name: 'Rad etish' }));
    fireEvent.change(screen.getByLabelText(/Rad etish sababi/), {
      target: { value: '  Hujjatlar to‘liq emas  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Rad etishni tasdiqlash' }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(`/admin/veterinarians/${PROFILE_ID}/reject`, {
        reason: 'Hujjatlar to‘liq emas',
      }),
    );
  });

  it('displays a 422 invalid-transition error from the server', async () => {
    apiPost.mockRejectedValueOnce(
      new ApiClientError(422, 'INVALID_STATE_TRANSITION', 'Only a pending profile can be approved'),
    );
    renderActions('PENDING');

    approveThroughDialog();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Holat o‘zgarishi mumkin emas/,
    );
  });

  it('disables the confirmation while the approval request is pending', async () => {
    let resolveRequest!: (value: unknown) => void;
    apiPost.mockImplementation(
      () => new Promise((resolve) => { resolveRequest = resolve; }),
    );
    renderActions('PENDING');

    approveThroughDialog();
    const dialog = screen.getByRole('dialog');

    expect(
      await within(dialog).findByRole('button', { name: /Bajarilmoqda/ }),
    ).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Bekor qilish' })).toBeDisabled();

    resolveRequest({ id: PROFILE_ID });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
