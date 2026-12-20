import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '@/app/providers/AuthProvider';
import { LanguageProvider } from '@/shared/i18n/LanguageProvider';
import { AuthCard } from './AuthCard';
import { LoginForm } from '@/features/auth-login/ui/LoginForm';
import { RegisterForm } from '@/features/auth-register/ui/RegisterForm';
import { vi } from 'vitest';

const mockLogin = vi.fn();
const mockRegister = vi.fn();

vi.mock('@/app/providers/AuthProvider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/AuthProvider')>();
  return {
    ...actual,
    useAuth: () => ({
      login: mockLogin,
      register: mockRegister,
      status: 'anonymous',
    }),
  };
});

describe('AuthCard', () => {
  it('renders login form by default', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <LanguageProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<AuthCard><LoginForm onSuccess={() => {}} /></AuthCard>} />
              <Route path="/register" element={<AuthCard><RegisterForm onSuccess={() => {}} /></AuthCard>} />
            </Routes>
          </AuthProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.getByText(/Xush kelibsiz!/i)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: /Xush kelibsiz!/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Telefon raqami/i)).toBeInTheDocument();
  });

  it('switches to register form when tab is clicked', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <LanguageProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<AuthCard><LoginForm onSuccess={() => {}} /></AuthCard>} />
              <Route path="/register" element={<AuthCard><RegisterForm onSuccess={() => {}} /></AuthCard>} />
            </Routes>
          </AuthProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText(/Ro‘yxatdan o‘tish/i));
    expect(screen.getByText(/VetConnect bilan birga bo‘ling!/i)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: /VetConnect bilan birga bo‘ling!/i }),
    ).toBeInTheDocument();
  });
});