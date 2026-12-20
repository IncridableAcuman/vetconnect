import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/shared/i18n/LanguageProvider';
import { ApiClientError } from '@/shared/api/apiClient';
import { requestPasswordReset } from '@/entities/user/api';
import { ForgotPasswordPage } from './ForgotPasswordPage';

vi.mock('@/entities/user/api', () => ({
  requestPasswordReset: vi.fn(),
}));

const mockRequestReset = vi.mocked(requestPasswordReset);

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/forgot-password']}>
      <LanguageProvider>
        <ForgotPasswordPage />
      </LanguageProvider>
    </MemoryRouter>,
  );
}

describe('ForgotPasswordPage', () => {
  beforeEach(() => {
    mockRequestReset.mockReset();
  });

  it('rejects an invalid email before calling the API', async () => {
    renderPage();

    fireEvent.change(screen.getByLabelText('Elektron pochta'), {
      target: { value: 'not-an-email' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tiklash havolasini yuborish' }));

    await waitFor(() =>
      expect(screen.getByText('Elektron pochta manzili noto‘g‘ri')).toBeInTheDocument(),
    );
    expect(mockRequestReset).not.toHaveBeenCalled();
  });

  it('shows a neutral success state after submission', async () => {
    mockRequestReset.mockResolvedValue(undefined);
    renderPage();

    fireEvent.change(screen.getByLabelText('Elektron pochta'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tiklash havolasini yuborish' }));

    await waitFor(() =>
      expect(mockRequestReset).toHaveBeenCalledWith({ email: 'user@example.com' }),
    );
    expect(await screen.findByText('Xat yuborildi')).toBeInTheDocument();
    // The success copy must not claim that the account exists.
    expect(screen.getByText(/Agar bu manzil hisobga bog‘langan bo‘lsa/)).toBeInTheDocument();
  });

  it('shows an API error without leaking account existence', async () => {
    mockRequestReset.mockRejectedValue(
      new ApiClientError(429, 'RATE_LIMIT_EXCEEDED', 'Too many requests'),
    );
    renderPage();

    fireEvent.change(screen.getByLabelText('Elektron pochta'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tiklash havolasini yuborish' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests');
  });

  it('shows the loading state while sending', async () => {
    mockRequestReset.mockReturnValue(new Promise(() => {}));
    renderPage();

    fireEvent.change(screen.getByLabelText('Elektron pochta'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tiklash havolasini yuborish' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Yuborilmoqda/ })).toBeDisabled(),
    );
  });

  it('links back to the login page', () => {
    renderPage();

    expect(screen.getByRole('link', { name: /Kirish sahifasiga qaytish/ })).toHaveAttribute(
      'href',
      '/login',
    );
  });
});
