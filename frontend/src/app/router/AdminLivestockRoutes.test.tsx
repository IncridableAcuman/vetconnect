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
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>('@/shared/api/apiClient');
  return {
    ...actual,
    apiGet: (...args: unknown[]) => apiGet(...args),
    apiGetBlob: vi.fn().mockResolvedValue(new Blob()),
  };
});

const EMPTY_PAGE = {
  items: [], page: 0, size: 10, totalElements: 0, totalPages: 0, hasNext: false, hasPrevious: false,
};

beforeEach(() => {
  useAuth.mockReset();
  apiGet.mockReset();
  apiGet.mockResolvedValue(EMPTY_PAGE);
});

const ADMIN_HEADING = 'Chorva e’lonlarini moderatsiya qilish';

function visit(roles: string[] | null) {
  useAuth.mockReturnValue({
    status: roles ? 'authenticated' : 'anonymous',
    user: roles ? { id: '1', firstName: 'A', lastName: 'B', phoneNumber: '+998901234567', email: null, accountStatus: 'ACTIVE', roles, createdAt: '', updatedAt: '' } : null,
    ensureSession: vi.fn().mockResolvedValue(Boolean(roles)),
  });
  window.history.pushState({}, '', '/admin/livestock');
  render(<App />);
}

describe('admin livestock route authorization', () => {
  it('redirects guests to login', async () => {
    visit(null);
    expect((await screen.findAllByRole('button', { name: /Kirish/i })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('heading', { name: ADMIN_HEADING })).not.toBeInTheDocument();
  });

  it.each([['USER'], ['PROVIDER']])('denies %s', async (role) => {
    visit([role]);
    await Promise.resolve();
    expect(screen.queryByRole('heading', { name: ADMIN_HEADING })).not.toBeInTheDocument();
  });

  it('allows ADMIN', async () => {
    visit(['ADMIN']);
    expect(await screen.findByRole('heading', { name: ADMIN_HEADING })).toBeInTheDocument();
  });
});
