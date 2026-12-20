import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

const useAuth = vi.fn();

vi.mock('@/app/providers/AuthProvider', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  useAuth: () => useAuth(),
}));

const apiGet = vi.fn();
vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>(
    '@/shared/api/apiClient',
  );
  return {
    ...actual,
    apiGet: (...args: unknown[]) => apiGet(...args),
  };
});

function pageOf(items: unknown[]) {
  return {
    items,
    page: 0,
    size: 10,
    totalElements: items.length,
    totalPages: items.length ? 1 : 0,
    hasNext: false,
    hasPrevious: false,
  };
}

beforeEach(() => {
  useAuth.mockReset();
  apiGet.mockReset();
  apiGet.mockResolvedValue(pageOf([]));
});

describe('pharmacy routes', () => {
  it('serves the public directory without authentication', async () => {
    useAuth.mockReturnValue({
      status: 'anonymous',
      user: null,
      ensureSession: vi.fn().mockResolvedValue(false),
    });
    window.history.pushState({}, '', '/pharmacies');
    render(<App />);

    // The public directory was redesigned (Checkpoint E): the visible title is
    // now "Dorixonalar" instead of the old "Dorixonalar katalogi".
    expect(await screen.findByRole('heading', { name: 'Dorixonalar' })).toBeInTheDocument();
  });

  it('redirects authenticated non-providers away from provider pharmacy management', () => {
    useAuth.mockReturnValue({
      status: 'authenticated',
      user: { id: '1', roles: ['USER'] },
      ensureSession: vi.fn().mockResolvedValue(true),
    });
    window.history.pushState({}, '', '/provider/pharmacies');
    render(<App />);

    expect(screen.queryByRole('heading', { name: 'Mening dorixonalarim' })).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Xush kelibsiz|VetConnect — chorvachilik uchun/i }),
    ).toBeInTheDocument();
  });

  it('redirects non-admins away from pharmacy moderation', () => {
    useAuth.mockReturnValue({
      status: 'authenticated',
      user: { id: '1', roles: ['PROVIDER'] },
      ensureSession: vi.fn().mockResolvedValue(true),
    });
    window.history.pushState({}, '', '/admin/pharmacies');
    render(<App />);

    expect(
      screen.queryByRole('heading', { name: 'Dorixona filiallarini moderatsiya qilish' }),
    ).not.toBeInTheDocument();
  });

  it('allows ADMIN to open pharmacy moderation', async () => {
    useAuth.mockReturnValue({
      status: 'authenticated',
      user: { id: '1', roles: ['ADMIN'] },
      ensureSession: vi.fn().mockResolvedValue(true),
    });
    window.history.pushState({}, '', '/admin/pharmacies');
    render(<App />);

    expect(
      await screen.findByRole('heading', {
        name: 'Dorixona filiallarini moderatsiya qilish',
      }),
    ).toBeInTheDocument();
  });
});
