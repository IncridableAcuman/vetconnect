import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '@/app/providers/AuthProvider';
import { LanguageProvider } from '@/shared/i18n/LanguageProvider';
import { RegisterForm } from './RegisterForm';
import { vi } from 'vitest';

const mockRegister = vi.fn();

vi.mock('@/app/providers/AuthProvider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/AuthProvider')>();
  return {
    ...actual,
    useAuth: () => ({
      register: mockRegister,
      status: 'anonymous',
    }),
  };
});

describe('RegisterForm', () => {
  it('renders correctly', () => {
    render(
      <MemoryRouter>
        <LanguageProvider>
          <AuthProvider>
            <RegisterForm onSuccess={() => {}} />
          </AuthProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.getByLabelText(/Ism/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Familiya/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Telefon raqami/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Elektron pochta/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Parol$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Parolni tasdiqlash/i)).toBeInTheDocument();
  });

  it('shows validation errors on empty submit', async () => {
    render(
      <MemoryRouter>
        <LanguageProvider>
          <AuthProvider>
            <RegisterForm onSuccess={() => {}} />
          </AuthProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Ro‘yxatdan o‘tish/i }));

    await waitFor(() => {
      expect(screen.getByText(/Ism kiritilishi shart/i)).toBeInTheDocument();
      expect(screen.getByText(/Familiya kiritilishi shart/i)).toBeInTheDocument();
      expect(screen.getByText(/Telefon raqami kiritilishi shart/i)).toBeInTheDocument();
      expect(screen.getByText(/Parol kamida 8 belgidan iborat bo‘lishi kerak/i)).toBeInTheDocument();
      expect(screen.getByText(/Parolni tasdiqlang/i)).toBeInTheDocument();
    });
  });

  it('calls register with correct values on valid submit', async () => {
    mockRegister.mockResolvedValue({});
    const onSuccess = vi.fn();
    render(
      <MemoryRouter>
        <LanguageProvider>
          <AuthProvider>
            <RegisterForm onSuccess={onSuccess} />
          </AuthProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Ism/i), { target: { value: 'John' } });
    fireEvent.change(screen.getByLabelText(/Familiya/i), { target: { value: 'Doe' } });
    fireEvent.change(screen.getByLabelText(/Telefon raqami/i), { target: { value: '+998901234567' } });
    fireEvent.change(screen.getByLabelText(/^Parol$/i), { target: { value: 'password123' } });
    fireEvent.change(screen.getByLabelText(/Parolni tasdiqlash/i), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: /Ro‘yxatdan o‘tish/i }));

    await waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith({
        firstName: 'John',
        lastName: 'Doe',
        phoneNumber: '+998901234567',
        password: 'password123',
        email: undefined,
      });
      expect(onSuccess).toHaveBeenCalled();
    });
  });

  it('toggles password visibility', () => {
    render(
      <MemoryRouter>
        <LanguageProvider>
          <AuthProvider>
            <RegisterForm onSuccess={() => {}} />
          </AuthProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    const passwordInput = screen.getByLabelText(/^Parol$/i);
    expect(passwordInput).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getAllByRole('button', { name: /Show password/i })[0]!);
    expect(passwordInput).toHaveAttribute('type', 'text');
  });
});