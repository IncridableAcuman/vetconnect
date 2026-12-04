import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { RequireAuth } from './RequireAuth';

const useAuth = vi.fn();

vi.mock('@/app/providers/AuthProvider', () => ({
  useAuth: () => useAuth(),
}));

function renderProtected(roles?: ('USER' | 'PROVIDER' | 'ADMIN')[]) {
  return render(
    <MemoryRouter initialEntries={['/protected']}>
      <Routes>
        <Route
          path="/protected"
          element={
            <RequireAuth roles={roles}>
              <div>secret content</div>
            </RequireAuth>
          }
        />
        <Route path="/login" element={<div>login page</div>} />
        <Route path="/" element={<div>home</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RequireAuth protected routes', () => {
  it('redirects anonymous users to login', async () => {
    useAuth.mockReturnValue({
      status: 'anonymous',
      user: null,
      ensureSession: vi.fn().mockResolvedValue(false),
    });
    renderProtected();
    expect(await screen.findByText('login page')).toBeInTheDocument();
    expect(screen.queryByText('secret content')).not.toBeInTheDocument();
  });

  it('renders children for authenticated users', async () => {
    useAuth.mockReturnValue({
      status: 'authenticated',
      user: { id: '1', roles: ['USER'] },
      ensureSession: vi.fn().mockResolvedValue(true),
    });
    renderProtected();
    expect(await screen.findByText('secret content')).toBeInTheDocument();
  });

  it('redirects authenticated users lacking the required role', async () => {
    useAuth.mockReturnValue({
      status: 'authenticated',
      user: { id: '1', roles: ['USER'] },
      ensureSession: vi.fn().mockResolvedValue(true),
    });
    renderProtected(['PROVIDER']);
    expect(await screen.findByText('home')).toBeInTheDocument();
    expect(screen.queryByText('secret content')).not.toBeInTheDocument();
  });

  it('renders children when required role is present', async () => {
    useAuth.mockReturnValue({
      status: 'authenticated',
      user: { id: '1', roles: ['PROVIDER'] },
      ensureSession: vi.fn().mockResolvedValue(true),
    });
    renderProtected(['PROVIDER']);
    expect(await screen.findByText('secret content')).toBeInTheDocument();
  });

  it('requires ADMIN for admin pages', async () => {
    useAuth.mockReturnValue({
      status: 'authenticated',
      user: { id: '1', roles: ['PROVIDER'] },
      ensureSession: vi.fn().mockResolvedValue(true),
    });
    renderProtected(['ADMIN']);
    expect(await screen.findByText('home')).toBeInTheDocument();
  });
});
