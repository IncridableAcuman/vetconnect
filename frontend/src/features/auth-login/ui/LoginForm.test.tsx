import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '@/app/providers/AuthProvider';
import { LanguageProvider } from '@/shared/i18n/LanguageProvider';
import { LoginForm } from './LoginForm';
import { vi } from 'vitest';

const mockLogin = vi.fn();

vi.mock('@/app/providers/AuthProvider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/AuthProvider')>();
  return {
    ...actual,
    useAuth: () => ({
      login: mockLogin,
      status: 'anonymous',
    }),
  };
});

describe('LoginForm', () => {
  it('renders correctly', () => {
    render(
      <MemoryRouter>
        <LanguageProvider>
          <AuthProvider>
            <LoginForm onSuccess={() => {}} />
          </AuthProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.getByLabelText(/Telefon raqami/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Parol/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Kirish/i })).toBeInTheDocument();
  });

  it('shows validation errors on empty submit', async () => {
    render(
      <MemoryRouter>
        <LanguageProvider>
          <AuthProvider>
            <LoginForm onSuccess={() => {}} />
          </AuthProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Kirish/i }));

    await waitFor(() => {
      expect(screen.getByText(/Telefon raqami kiritilishi shart/i)).toBeInTheDocument();
      expect(screen.getByText(/Parol kiritilishi shart/i)).toBeInTheDocument();
    });
  });

  it('calls login with correct values on valid submit', async () => {
    mockLogin.mockResolvedValue({});
    const onSuccess = vi.fn();
    render(
      <MemoryRouter>
        <LanguageProvider>
          <AuthProvider>
            <LoginForm onSuccess={onSuccess} />
          </AuthProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Telefon raqami/i), { target: { value: '+998901234567' } });
    fireEvent.change(screen.getByLabelText(/Parol/i), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: /Kirish/i }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith({ phoneNumber: '+998901234567', password: 'password123' });
      expect(onSuccess).toHaveBeenCalled();
    });
  });

  it('toggles password visibility', () => {
    render(
      <MemoryRouter>
        <LanguageProvider>
          <AuthProvider>
            <LoginForm onSuccess={() => {}} />
          </AuthProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    const passwordInput = screen.getByLabelText(/Parol/i);
    expect(passwordInput).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: /Show password/i }));
    expect(passwordInput).toHaveAttribute('type', 'text');
  });
});