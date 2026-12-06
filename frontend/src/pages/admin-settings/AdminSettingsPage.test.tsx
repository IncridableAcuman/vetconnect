import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/shared/i18n';
import { AdminSettingsPage } from './AdminSettingsPage';

const useAuth = vi.fn();
vi.mock('@/app/providers/AuthProvider', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  useAuth: () => useAuth(),
}));

const ADMIN = {
  id: '11111111-1111-1111-1111-111111111111',
  phoneNumber: '+998901200999',
  email: 'admin@vetconnect.uz',
  firstName: 'Dilshod',
  lastName: 'Rahimov',
  accountStatus: 'ACTIVE' as const,
  roles: ['ADMIN' as const],
  createdAt: '2026-12-03T06:55:00Z',
  updatedAt: '2026-12-03T06:55:00Z',
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/admin/settings']}>
      <LanguageProvider>
        <AdminSettingsPage />
      </LanguageProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  useAuth.mockReset();
  useAuth.mockReturnValue({ user: ADMIN, status: 'authenticated', logout: vi.fn(), ensureSession: vi.fn() });
});

describe('AdminSettingsPage', () => {
  it('renders platform and session-backed settings', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Sozlamalar' })).toBeInTheDocument();
    expect(
      screen.getByText('VetConnect platformasining boshqaruv sozlamalari.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Dilshod Rahimov')).toBeInTheDocument();
    expect(screen.getByText('+998901200999')).toBeInTheDocument();
    expect(screen.getByText("Faqat o'qish")).toBeInTheDocument();
  });

  it('does not render save buttons because nothing persists to the backend', () => {
    renderPage();

    expect(screen.queryByRole('button', { name: /Saqlash/i })).not.toBeInTheDocument();
    expect(
      screen.getByText(/Platforma sozlamalarini saqlash uchun backend API hali mavjud emas/),
    ).toBeInTheDocument();
  });
});
