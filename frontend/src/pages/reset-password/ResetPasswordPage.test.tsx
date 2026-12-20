import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/shared/i18n/LanguageProvider';
import { ApiClientError } from '@/shared/api/apiClient';
import { resetPassword } from '@/entities/user/api';
import { ResetPasswordPage } from './ResetPasswordPage';

vi.mock('@/entities/user/api', () => ({
  resetPassword: vi.fn(),
}));

const mockReset = vi.mocked(resetPassword);

function renderPage(route = '/reset-password?token=valid-token') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <LanguageProvider>
        <ResetPasswordPage />
      </LanguageProvider>
    </MemoryRouter>,
  );
}

function fill(next: string, confirm: string) {
  fireEvent.change(screen.getByLabelText('Yangi parol'), { target: { value: next } });
  fireEvent.change(screen.getByLabelText('Yangi parolni tasdiqlang'), {
    target: { value: confirm },
  });
}

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    mockReset.mockReset();
  });

  it('shows an invalid-link state when the token is missing', () => {
    renderPage('/reset-password');

    expect(screen.getByRole('alert')).toHaveTextContent(/yaroqsiz yoki muddati tugagan/);
    expect(screen.queryByLabelText('Yangi parol')).not.toBeInTheDocument();
  });

  it('shows the confirmation mismatch error locally', async () => {
    renderPage();

    fill('NewPassword123', 'Different123');
    fireEvent.click(screen.getByRole('button', { name: 'Parolni yangilash' }));

    await waitFor(() => expect(screen.getByText('Parollar mos kelmadi')).toBeInTheDocument());
    expect(mockReset).not.toHaveBeenCalled();
  });

  it('submits the token and shows the success state', async () => {
    mockReset.mockResolvedValue(undefined);
    renderPage();

    fill('NewPassword123', 'NewPassword123');
    fireEvent.click(screen.getByRole('button', { name: 'Parolni yangilash' }));

    await waitFor(() =>
      expect(mockReset).toHaveBeenCalledWith({
        token: 'valid-token',
        newPassword: 'NewPassword123',
        confirmPassword: 'NewPassword123',
      }),
    );
    expect(await screen.findByText('Parol yangilandi')).toBeInTheDocument();
  });

  it('maps an expired token error to the translated invalid-link message', async () => {
    mockReset.mockRejectedValue(
      new ApiClientError(
        400,
        'INVALID_PASSWORD_RESET_TOKEN',
        'Password reset link is invalid or has expired',
      ),
    );
    renderPage();

    fill('NewPassword123', 'NewPassword123');
    fireEvent.click(screen.getByRole('button', { name: 'Parolni yangilash' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Tiklash havolasi yaroqsiz yoki muddati tugagan. Yangi havola so‘rang.',
    );
  });

  it('shows the loading state while saving', async () => {
    mockReset.mockReturnValue(new Promise(() => {}));
    renderPage();

    fill('NewPassword123', 'NewPassword123');
    fireEvent.click(screen.getByRole('button', { name: 'Parolni yangilash' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Saqlanmoqda/ })).toBeDisabled(),
    );
  });
});
