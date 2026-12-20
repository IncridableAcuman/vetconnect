import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '@/shared/api/apiClient';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { AdminUsersPage } from './AdminUsersPage';

const apiGet = vi.fn();
const apiPost = vi.fn();
const apiPatch = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>(
    '@/shared/api/apiClient',
  );
  return {
    ...actual,
    apiGet: (...args: unknown[]) => apiGet(...args),
    apiPost: (...args: unknown[]) => apiPost(...args),
    apiPatch: (...args: unknown[]) => apiPatch(...args),
  };
});

const ACTIVE_USER = {
  id: '11111111-1111-1111-1111-111111111111',
  firstName: 'Ali',
  lastName: 'Valiyev',
  phoneNumber: '+998901112233',
  email: 'ali@example.uz',
  roles: ['USER'],
  accountStatus: 'ACTIVE',
  createdAt: '2026-01-05T10:00:00Z',
};

const BLOCKED_USER = {
  id: '22222222-2222-2222-2222-222222222222',
  firstName: 'Zarina',
  lastName: 'Karimova',
  phoneNumber: '+998902223344',
  email: null,
  roles: ['PROVIDER'],
  accountStatus: 'BLOCKED',
  createdAt: '2026-01-06T10:00:00Z',
};

const PAGE = {
  items: [ACTIVE_USER, BLOCKED_USER],
  page: 0,
  size: 10,
  totalElements: 12,
  totalPages: 2,
  hasNext: true,
  hasPrevious: false,
};

const DETAIL = { ...ACTIVE_USER, updatedAt: '2026-02-01T12:00:00Z' };

beforeEach(() => {
  apiGet.mockReset();
  apiPost.mockReset();
  apiPatch.mockReset();
  apiGet.mockImplementation((path: string) => {
    if (path.startsWith('/admin/users?')) return Promise.resolve(PAGE);
    if (path.startsWith('/admin/users/')) return Promise.resolve(DETAIL);
    return Promise.resolve(null);
  });
  apiPost.mockResolvedValue({
    userId: ACTIVE_USER.id,
    action: 'BLOCK',
    accountStatus: 'BLOCKED',
  });
  apiPatch.mockResolvedValue({ ...DETAIL, roles: ['USER', 'PROVIDER'] });
});

function renderPage() {
  return renderWithProviders(<AdminUsersPage />, { route: '/admin/users' });
}

function listCalls(): string[] {
  return apiGet.mock.calls
    .map((call) => call[0] as string)
    .filter((path) => path.startsWith('/admin/users?'));
}

function tableRow(name: string): HTMLElement {
  const cell = screen.getAllByText(name).find((node) => node.closest('tr'));
  if (!cell) throw new Error(`No table row for ${name}`);
  return cell.closest('tr') as HTMLElement;
}

async function openBlockDialog(name: string) {
  const row = tableRow(name);
  fireEvent.click(within(row).getByRole('button', { name: /^Bloklash$/ }));
  return screen.findByRole('dialog', { name: 'Foydalanuvchini bloklash' });
}

describe('AdminUsersPage', () => {
  it('renders the user table from the real directory endpoint', async () => {
    renderPage();

    const activeNameNodes = await screen.findAllByText('Ali Valiyev');
    // Both responsive layouts render (CSS hides one at runtime): the desktop
    // table row and the mobile card list item.
    expect(activeNameNodes.some((node) => node.closest('table'))).toBe(true);
    expect(activeNameNodes.some((node) => node.closest('ul'))).toBe(true);
    expect(screen.getAllByText('Zarina Karimova')).not.toHaveLength(0);
    expect(screen.getAllByText('+998901112233')).not.toHaveLength(0);
    const table = screen.getByRole('table');
    expect(within(table).getByText('Bloklangan')).toBeInTheDocument();
    expect(within(table).getAllByText('Foydalanuvchi').length).toBeGreaterThan(0);
    expect(within(table).getAllByText('Provayder').length).toBeGreaterThan(0);
    expect(apiGet).toHaveBeenCalledWith(
      expect.stringContaining('/admin/users?page=0&size=10'),
    );
    expect(screen.getByText('Jami 12 ta foydalanuvchi')).toBeInTheDocument();
  });

  it('shows a loading state while the list is pending', async () => {
    let resolve: (value: unknown) => void = () => {};
    apiGet.mockImplementation(
      () => new Promise((resolvePromise) => {
        resolve = resolvePromise;
      }),
    );
    renderPage();

    expect(await screen.findByRole('status')).toBeInTheDocument();
    resolve(PAGE);
    expect(await screen.findAllByText('Ali Valiyev')).not.toHaveLength(0);
  });

  it('shows an error state with a working retry', async () => {
    apiGet.mockRejectedValueOnce(new Error('boom'));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(/yuklab bo'lmadi/i);

    fireEvent.click(screen.getByRole('button', { name: /Qayta urinish/ }));
    expect(await screen.findAllByText('Ali Valiyev')).not.toHaveLength(0);
  });

  it('shows an empty state when no user matches', async () => {
    apiGet.mockResolvedValue({
      ...PAGE,
      items: [],
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
    });
    renderPage();

    expect(await screen.findByText('Foydalanuvchi topilmadi.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('debounces the search term and sends it to the server without submitting', async () => {
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.change(screen.getByLabelText('Qidirish'), { target: { value: 'zarina' } });

    await waitFor(
      () => expect(apiGet).toHaveBeenCalledWith(expect.stringContaining('q=zarina')),
      { timeout: 1500 },
    );
    expect(screen.getByText('12 ta natija')).toBeInTheDocument();
  });

  it('sends the search term immediately on submit', async () => {
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.change(screen.getByLabelText('Qidirish'), { target: { value: 'ali' } });
    fireEvent.click(screen.getByRole('button', { name: 'Qidirish' }));

    await waitFor(() => expect(apiGet).toHaveBeenCalledWith(expect.stringContaining('q=ali')));
  });

  it('sends role and status filters to the server together with the search term', async () => {
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.change(screen.getByLabelText('Rol'), { target: { value: 'PROVIDER' } });
    fireEvent.change(screen.getByLabelText('Holat'), { target: { value: 'BLOCKED' } });
    fireEvent.change(screen.getByLabelText('Qidirish'), { target: { value: 'zarina' } });

    await waitFor(() => {
      const lastCall = listCalls().at(-1) ?? '';
      expect(lastCall).toContain('role=PROVIDER');
      expect(lastCall).toContain('status=BLOCKED');
      expect(lastCall).toContain('q=zarina');
      expect(lastCall).toContain('page=0');
    });
  });

  it('clears every filter with the reset action', async () => {
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.change(screen.getByLabelText('Rol'), { target: { value: 'PROVIDER' } });
    fireEvent.change(screen.getByLabelText('Holat'), { target: { value: 'BLOCKED' } });
    await waitFor(() => expect(listCalls().at(-1)).toContain('role=PROVIDER'));

    fireEvent.click(screen.getByRole('button', { name: /Filtrlarni tozalash/ }));

    await waitFor(() => {
      const lastCall = listCalls().at(-1) ?? '';
      expect(lastCall).not.toContain('role=');
      expect(lastCall).not.toContain('status=');
    });
  });

  it('requests the next page from the server', async () => {
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.click(screen.getByRole('button', { name: /Keyingi/ }));

    await waitFor(() => expect(apiGet).toHaveBeenCalledWith(expect.stringContaining('page=1')));
  });

  it('changes the server page size and resets to the first page', async () => {
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.click(screen.getByRole('button', { name: /Keyingi/ }));
    await waitFor(() => expect(listCalls().at(-1)).toContain('page=1'));

    fireEvent.change(screen.getByLabelText('Sahifa hajmi'), { target: { value: '20' } });

    await waitFor(() => {
      const lastCall = listCalls().at(-1) ?? '';
      expect(lastCall).toContain('size=20');
      expect(lastCall).toContain('page=0');
    });
  });

  it('loads user details into the drawer', async () => {
    let resolveDetail: (value: unknown) => void = () => {};
    apiGet.mockImplementation((path: string) => {
      if (path.startsWith('/admin/users?')) return Promise.resolve(PAGE);
      return new Promise((resolvePromise) => {
        resolveDetail = resolvePromise;
      });
    });
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.click(within(tableRow('Ali Valiyev')).getByRole('button', { name: 'Batafsil' }));

    const drawer = await screen.findByRole('dialog', { name: "Foydalanuvchi ma'lumotlari" });
    expect(within(drawer).getByRole('status')).toBeInTheDocument();

    resolveDetail(DETAIL);
    expect(await within(drawer).findByText('ali@example.uz')).toBeInTheDocument();
    expect(apiGet).toHaveBeenCalledWith(`/admin/users/${ACTIVE_USER.id}`);
  });

  it('shows a dedicated not-found state for a missing detail record', async () => {
    apiGet.mockImplementation((path: string) => {
      if (path.startsWith('/admin/users?')) return Promise.resolve(PAGE);
      return Promise.reject(new ApiClientError(404, 'RESOURCE_NOT_FOUND', 'User not found'));
    });
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.click(within(tableRow('Ali Valiyev')).getByRole('button', { name: 'Batafsil' }));

    const drawer = await screen.findByRole('dialog', { name: "Foydalanuvchi ma'lumotlari" });
    expect(await within(drawer).findByText('Foydalanuvchi topilmadi.')).toBeInTheDocument();
  });

  it('requires a reason before blocking and then calls the API', async () => {
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    const dialog = await openBlockDialog('Ali Valiyev');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bloklash' }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent(/kamida 3 belgi/);
    expect(apiPost).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText('Sabab (majburiy)'), {
      target: { value: 'firibgarlik belgilari' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bloklash' }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(`/admin/users/${ACTIVE_USER.id}/block`, {
        reason: 'firibgarlik belgilari',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Ali Valiyev bloklandi.')).toBeInTheDocument();
  });

  it('refreshes the list after a successful block', async () => {
    renderPage();
    await screen.findAllByText('Ali Valiyev');
    const before = listCalls().length;

    const dialog = await openBlockDialog('Ali Valiyev');
    fireEvent.change(within(dialog).getByLabelText('Sabab (majburiy)'), {
      target: { value: 'qoidabuzarlik' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bloklash' }));

    await waitFor(() => expect(listCalls().length).toBeGreaterThan(before));
  });

  it('unblocks with an optional reason and notifies the admin', async () => {
    apiPost.mockResolvedValue({
      userId: BLOCKED_USER.id,
      action: 'UNBLOCK',
      accountStatus: 'ACTIVE',
    });
    renderPage();
    await screen.findAllByText('Zarina Karimova');

    fireEvent.click(
      within(tableRow('Zarina Karimova')).getByRole('button', { name: /Blokdan chiqarish/ }),
    );

    const dialog = await screen.findByRole('dialog', { name: 'Blokdan chiqarish' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Blokdan chiqarish' }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(`/admin/users/${BLOCKED_USER.id}/unblock`, {}),
    );
    expect(await screen.findByText('Zarina Karimova blokdan chiqarildi.')).toBeInTheDocument();
  });

  it('shows a friendly message when the admin lacks permission', async () => {
    apiPost.mockRejectedValue(new ApiClientError(403, 'FORBIDDEN', 'Forbidden'));
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    const dialog = await openBlockDialog('Ali Valiyev');
    fireEvent.change(within(dialog).getByLabelText('Sabab (majburiy)'), {
      target: { value: 'sababli urinish' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bloklash' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/ruxsat yo'q/i);
  });

  it('shows a friendly message for a state conflict', async () => {
    apiPost.mockRejectedValue(
      new ApiClientError(409, 'INVALID_STATE_TRANSITION', 'Invalid account status transition'),
    );
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    const dialog = await openBlockDialog('Ali Valiyev');
    fireEvent.change(within(dialog).getByLabelText('Sabab (majburiy)'), {
      target: { value: 'sababli urinish' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bloklash' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/konfliktga uchradi/i);
  });

  it('closes the moderation dialog with Escape without submitting', async () => {
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    await openBlockDialog('Ali Valiyev');
    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('rejects an over-long block reason before calling the API', async () => {
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    const dialog = await openBlockDialog('Ali Valiyev');
    fireEvent.change(within(dialog).getByLabelText('Sabab (majburiy)'), {
      target: { value: 'x'.repeat(2001) },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bloklash' }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent(/2000 belgidan oshmasligi/);
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('validates the create-user form before calling the API', async () => {
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.click(screen.getByRole('button', { name: /Yangi foydalanuvchi/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Yangi foydalanuvchi' });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Foydalanuvchi yaratish' }));

    expect(await within(dialog).findByText('Ism kiritilishi shart')).toBeInTheDocument();
    expect(within(dialog).getByText('Familiya kiritilishi shart')).toBeInTheDocument();
    expect(within(dialog).getByText('Telefon raqami kiritilishi shart')).toBeInTheDocument();
    expect(within(dialog).getByText(/Parol kamida 8 belgi/)).toBeInTheDocument();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('creates a user with selected roles and shows success feedback', async () => {
    apiPost.mockImplementation((path: string) => {
      if (path === '/admin/users') {
        return Promise.resolve({
          ...DETAIL,
          id: '33333333-3333-3333-3333-333333333333',
          firstName: 'Yangi',
          lastName: 'User',
          email: 'yangi@example.uz',
          roles: ['USER', 'PROVIDER'],
        });
      }
      return Promise.resolve({ userId: ACTIVE_USER.id, action: 'BLOCK', accountStatus: 'BLOCKED' });
    });
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.click(screen.getByRole('button', { name: /Yangi foydalanuvchi/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Yangi foydalanuvchi' });
    fireEvent.change(within(dialog).getByLabelText('Ism'), { target: { value: 'Yangi' } });
    fireEvent.change(within(dialog).getByLabelText('Familiya'), { target: { value: 'User' } });
    fireEvent.change(within(dialog).getByLabelText('Telefon raqami'), {
      target: { value: '+998901234567' },
    });
    fireEvent.change(within(dialog).getByLabelText('Email (ixtiyoriy)'), {
      target: { value: 'yangi@example.uz' },
    });
    fireEvent.change(within(dialog).getByLabelText('Boshlang‘ich parol'), {
      target: { value: 'InitialPass1' },
    });
    fireEvent.click(within(dialog).getByLabelText('Provayder'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Foydalanuvchi yaratish' }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith('/admin/users', {
        firstName: 'Yangi',
        lastName: 'User',
        phoneNumber: '+998901234567',
        email: 'yangi@example.uz',
        password: 'InitialPass1',
        roles: ['USER', 'PROVIDER'],
      }),
    );
    expect(await screen.findByText('Yangi User yaratildi.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows a friendly duplicate error when creating a user', async () => {
    apiPost.mockRejectedValue(
      new ApiClientError(409, 'PHONE_NUMBER_ALREADY_REGISTERED', 'Phone number is already registered'),
    );
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.click(screen.getByRole('button', { name: /Yangi foydalanuvchi/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Yangi foydalanuvchi' });
    fireEvent.change(within(dialog).getByLabelText('Ism'), { target: { value: 'Dup' } });
    fireEvent.change(within(dialog).getByLabelText('Familiya'), { target: { value: 'User' } });
    fireEvent.change(within(dialog).getByLabelText('Telefon raqami'), {
      target: { value: '+998901234567' },
    });
    fireEvent.change(within(dialog).getByLabelText('Boshlang‘ich parol'), {
      target: { value: 'InitialPass1' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Foydalanuvchi yaratish' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/allaqachon ro‘yxatdan o‘tgan/);
  });

  it('updates non-sensitive roles without an extra confirmation', async () => {
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.click(
      within(tableRow('Ali Valiyev')).getByRole('button', { name: 'Rollar' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Rollarni boshqarish' });
    expect(within(dialog).getByLabelText('Foydalanuvchi')).toBeChecked();
    expect(within(dialog).getByLabelText('Provayder')).not.toBeChecked();

    fireEvent.click(within(dialog).getByLabelText('Provayder'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));

    await waitFor(() =>
      expect(apiPatch).toHaveBeenCalledWith(`/admin/users/${ACTIVE_USER.id}/roles`, {
        roles: ['USER', 'PROVIDER'],
      }),
    );
    expect(await screen.findByText('Ali Valiyev rollari yangilandi.')).toBeInTheDocument();
  });

  it('requires confirmation before granting the ADMIN role', async () => {
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.click(
      within(tableRow('Ali Valiyev')).getByRole('button', { name: 'Rollar' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Rollarni boshqarish' });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Administrator/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));

    const confirm = await screen.findByRole('dialog', {
      name: 'Rol o‘zgarishini tasdiqlash',
    });
    expect(apiPatch).not.toHaveBeenCalled();

    fireEvent.click(within(confirm).getByRole('button', { name: 'Tasdiqlash' }));

    await waitFor(() =>
      expect(apiPatch).toHaveBeenCalledWith(`/admin/users/${ACTIVE_USER.id}/roles`, {
        roles: ['USER', 'ADMIN'],
      }),
    );
  });

  it('shows a clear error when the last active admin cannot be demoted', async () => {
    apiPatch.mockRejectedValue(
      new ApiClientError(409, 'LAST_ACTIVE_ADMIN', 'The last active administrator cannot lose the ADMIN role'),
    );
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.click(
      within(tableRow('Ali Valiyev')).getByRole('button', { name: 'Rollar' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Rollarni boshqarish' });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Administrator/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Saqlash' }));
    const confirm = await screen.findByRole('dialog', {
      name: 'Rol o‘zgarishini tasdiqlash',
    });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Tasdiqlash' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /Oxirgi faol administrator/,
    );
  });

  it('initiates a password reset only after confirmation and never shows a token', async () => {
    apiPost.mockResolvedValue({
      userId: ACTIVE_USER.id,
      expiresAt: '2026-12-19T12:30:00Z',
    });
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.click(
      within(tableRow('Ali Valiyev')).getByRole('button', { name: 'Parolni tiklash' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Parolni tiklashni boshlash' });
    expect(apiPost).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Havola yaratish' }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(`/admin/users/${ACTIVE_USER.id}/password-reset`, {}),
    );
    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent(/parolni tiklash havolasi yaratildi/i);
    expect(notice).toHaveTextContent(/bir martalik/);
    expect(notice.textContent?.toLowerCase()).not.toContain('token');
  });

  it('shows an error when password reset initiation fails', async () => {
    apiPost.mockRejectedValue(new ApiClientError(404, 'RESOURCE_NOT_FOUND', 'User not found'));
    renderPage();
    await screen.findAllByText('Ali Valiyev');

    fireEvent.click(
      within(tableRow('Ali Valiyev')).getByRole('button', { name: 'Parolni tiklash' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Parolni tiklashni boshlash' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Havola yaratish' }));

    expect(await screen.findByRole('alertdialog')).toHaveTextContent(/Foydalanuvchi topilmadi/);
  });
});
