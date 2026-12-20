import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/shared/i18n/LanguageProvider';
import { ApiClientError } from '@/shared/api/apiClient';
import { ChangePasswordForm } from './ChangePasswordForm';
import { changePassword } from '@/entities/user/api';

vi.mock('@/entities/user/api', () => ({
  changePassword: vi.fn(),
}));

const mockChangePassword = vi.mocked(changePassword);

function renderForm() {
  return render(
    <LanguageProvider>
      <ChangePasswordForm />
    </LanguageProvider>,
  );
}

function fill(current: string, next: string, confirm: string) {
  fireEvent.change(screen.getByLabelText('Joriy parol'), { target: { value: current } });
  fireEvent.change(screen.getByLabelText('Yangi parol'), { target: { value: next } });
  fireEvent.change(screen.getByLabelText('Yangi parolni tasdiqlang'), {
    target: { value: confirm },
  });
}

describe('ChangePasswordForm', () => {
  beforeEach(() => {
    mockChangePassword.mockReset();
  });

  it('renders the three password fields and never a token', () => {
    renderForm();

    expect(screen.getByLabelText('Joriy parol')).toBeInTheDocument();
    expect(screen.getByLabelText('Yangi parol')).toBeInTheDocument();
    expect(screen.getByLabelText('Yangi parolni tasdiqlang')).toBeInTheDocument();
    expect(screen.queryByText(/token|hash|jwt/i)).not.toBeInTheDocument();
  });

  it('shows validation errors on empty submit', async () => {
    renderForm();

    fireEvent.click(screen.getByRole('button', { name: 'Parolni yangilash' }));

    await waitFor(() => {
      expect(screen.getByText('Joriy parol kiritilishi shart')).toBeInTheDocument();
      expect(screen.getByText('Yangi parol kiritilishi shart')).toBeInTheDocument();
    });
    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it('rejects a confirmation mismatch before calling the API', async () => {
    renderForm();

    fill('OldPassword1', 'NewPassword123', 'OtherPassword123');
    fireEvent.click(screen.getByRole('button', { name: 'Parolni yangilash' }));

    await waitFor(() => expect(screen.getByText('Parollar mos kelmadi')).toBeInTheDocument());
    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it('submits valid values and shows the success state', async () => {
    mockChangePassword.mockResolvedValue(undefined);
    renderForm();

    fill('OldPassword1', 'NewPassword123', 'NewPassword123');
    fireEvent.click(screen.getByRole('button', { name: 'Parolni yangilash' }));

    await waitFor(() =>
      expect(mockChangePassword).toHaveBeenCalledWith({
        currentPassword: 'OldPassword1',
        newPassword: 'NewPassword123',
        confirmPassword: 'NewPassword123',
      }),
    );
    expect(
      await screen.findByText('Parol yangilandi. Boshqa qurilmalardagi sessiyalar yopildi.'),
    ).toBeInTheDocument();
  });

  it('shows the backend error message', async () => {
    mockChangePassword.mockRejectedValue(
      new ApiClientError(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect'),
    );
    renderForm();

    fill('WrongPassword1', 'NewPassword123', 'NewPassword123');
    fireEvent.click(screen.getByRole('button', { name: 'Parolni yangilash' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Current password is incorrect');
  });

  it('disables the button while the request is pending', async () => {
    mockChangePassword.mockReturnValue(new Promise(() => {}));
    renderForm();

    fill('OldPassword1', 'NewPassword123', 'NewPassword123');
    fireEvent.click(screen.getByRole('button', { name: 'Parolni yangilash' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Saqlanmoqda/ })).toBeDisabled(),
    );
  });
});
