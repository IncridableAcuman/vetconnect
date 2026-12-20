import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/shared/i18n/LanguageProvider';
import { AuthLayout } from './AuthLayout';

vi.mock('@/app/providers/AuthProvider', () => ({
  useAuth: () => ({ user: null, status: 'anonymous' }),
}));

describe('AuthLayout heading hierarchy', () => {
  it('leaves the page h1 to the auth card and keeps marketing text out of the heading outline', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <LanguageProvider>
          <Routes>
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<h1>Kirish</h1>} />
            </Route>
          </Routes>
        </LanguageProvider>
      </MemoryRouter>,
    );

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Kirish' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
  });
});
