import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { App } from '@/app/App';

const useAuth = vi.fn();
vi.mock('@/app/providers/AuthProvider', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  useAuth: () => useAuth(),
}));

const apiGet = vi.fn();
vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>('@/shared/api/apiClient');
  return { ...actual, apiGet: (...x: unknown[]) => apiGet(...x), apiPost: vi.fn().mockResolvedValue({}), apiPut: vi.fn().mockResolvedValue({}), apiPatch: vi.fn().mockResolvedValue({}) };
});

const page = { items: [], page: 0, size: 50, totalElements: 0, totalPages: 0, hasNext: false, hasPrevious: false };

function authenticated(roles = ['USER']) {
  useAuth.mockReturnValue({
    status: 'authenticated',
    user: { id: '1', firstName: 'Alisher', lastName: 'Karimov', phoneNumber: '+998901234567', email: null, accountStatus: 'ACTIVE', roles, createdAt: '', updatedAt: '' },
    ensureSession: vi.fn().mockResolvedValue(true),
    logout: vi.fn().mockResolvedValue(undefined),
    updateProfile: vi.fn(),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  apiGet.mockImplementation((path: string) => {
    if (path.includes('provider-applications')) return Promise.resolve([]);
    if (path.startsWith('/users/me')) return Promise.resolve({ id: '1', firstName: 'Alisher', lastName: 'Karimov', phoneNumber: '+998901234567', email: null, accountStatus: 'ACTIVE', roles: ['USER'], createdAt: '', updatedAt: '' });
    return Promise.resolve(page);
  });
});

const sidebar = () => screen.getByRole('navigation', { name: 'Panel navigatsiyasi' });

describe('persistent DashboardLayout', () => {
  it('renders persistent sidebar + topbar + mobile nav + main', async () => {
    authenticated();
    window.history.pushState({}, '', '/profile');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Profil', level: 1 })).toBeInTheDocument();
    expect(sidebar()).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Mobil panel navigatsiyasi' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    // no public navbar/footer inside dashboard
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
  });

  it.each([
    ['/profile', 'Profil'],
    ['/profile/me', 'Mening profilim'],
    ['/profile/listings', 'Mening e\'lonlarim'],
    ['/profile/provider-application', null],
    ['/profile/settings', 'Sozlamalar'],
    ['/profile/edit', null],
  ])('direct navigation to %s renders inside the same layout', async (route, heading) => {
    authenticated(['USER', 'PROVIDER']);
    window.history.pushState({}, '', route);
    render(<App />);
    await waitFor(() => expect(sidebar()).toBeInTheDocument());
    if (heading) {
      expect(await screen.findByRole('heading', { name: heading }, { timeout: 2000 })).toBeInTheDocument();
    }
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
  });

  it('navigation between sections keeps layout mounted, only content changes', async () => {
    authenticated(['USER', 'PROVIDER']);
    window.history.pushState({}, '', '/profile');
    render(<App />);
    const nav = await screen.findByRole('navigation', { name: 'Panel navigatsiyasi' });
    const navEl = nav;

    fireEvent.click(within(nav).getByRole('link', { name: 'Mening profilim' }));
    expect(await screen.findByRole('heading', { name: 'Mening profilim' })).toBeInTheDocument();
    expect(sidebar()).toBe(navEl); // same DOM node, not recreated

    fireEvent.click(within(nav).getByRole('link', { name: /Mening e.lonlarim/ }));
    expect(await screen.findByRole('heading', { name: /Mening e.lonlarim/ })).toBeInTheDocument();
    expect(sidebar()).toBe(navEl);

    fireEvent.click(within(nav).getByRole('link', { name: 'Provayder arizasi' }));
    await waitFor(() => expect(sidebar()).toBeInTheDocument());
    expect(sidebar()).toBe(navEl);

    fireEvent.click(within(nav).getByRole('link', { name: 'Sozlamalar' }));
    expect(await screen.findByRole('heading', { name: 'Sozlamalar' })).toBeInTheDocument();
    expect(sidebar()).toBe(navEl);

    // back
    fireEvent.click(within(nav).getByRole('link', { name: 'Bosh panel' }));
    expect(await screen.findByRole('heading', { name: 'Profil', level: 1 })).toBeInTheDocument();
    expect(sidebar()).toBe(navEl);
  });

  it('active navigation state reflects current route', async () => {
    authenticated();
    window.history.pushState({}, '', '/profile/settings');
    render(<App />);
    const link = await within(sidebar()).findByRole('link', { name: 'Sozlamalar' });
    expect(link).toHaveAttribute('aria-current', 'page');
  });

  it('unauthenticated users are redirected to login', async () => {
    useAuth.mockReturnValue({ status: 'anonymous', user: null, ensureSession: vi.fn().mockResolvedValue(false) });
    window.history.pushState({}, '', '/profile/settings');
    render(<App />);
    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Panel navigatsiyasi' })).not.toBeInTheDocument());
  });

  it('public routes keep public shell, not dashboard', async () => {
    window.history.pushState({}, '', '/livestock');
    apiGet.mockResolvedValue(page);
    render(<App />);
    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Panel navigatsiyasi' })).not.toBeInTheDocument());
  });

  it('no duplicate sidebar/topbar', async () => {
    authenticated();
    window.history.pushState({}, '', '/profile');
    render(<App />);
    await screen.findByRole('heading', { name: 'Profil', level: 1 });
    expect(screen.getAllByRole('navigation', { name: 'Panel navigatsiyasi' })).toHaveLength(1);
    expect(screen.getAllByRole('navigation', { name: 'Mobil panel navigatsiyasi' })).toHaveLength(1);
  });
});
