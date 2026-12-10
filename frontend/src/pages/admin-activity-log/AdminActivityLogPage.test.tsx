import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '@/shared/api/apiClient';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { AdminActivityLogPage } from './AdminActivityLogPage';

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

const ACTOR = {
  id: '11111111-1111-1111-1111-111111111111',
  firstName: 'Dilshod',
  lastName: 'Rahimov',
};

const ENTRY = {
  id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  actorId: ACTOR.id,
  actor: ACTOR,
  action: 'BLOCK_USER',
  targetType: 'USER',
  targetId: '22222222-2222-2222-2222-222222222222',
  metadata: { previousStatus: 'ACTIVE', newStatus: 'BLOCKED' },
  occurredAt: '2026-01-01T10:00:00Z',
};

const PAGE = {
  items: [ENTRY],
  page: 0,
  size: 20,
  totalElements: 25,
  totalPages: 2,
  hasNext: true,
  hasPrevious: false,
};

beforeEach(() => {
  apiGet.mockReset();
  apiGet.mockResolvedValue(PAGE);
});

function renderPage() {
  return renderWithProviders(<AdminActivityLogPage />, { route: '/admin/activity-log' });
}

function lastPath(): string {
  return apiGet.mock.calls.at(-1)?.[0] as string;
}

describe('AdminActivityLogPage', () => {
  it('shows a loading state', async () => {
    let resolve: (value: unknown) => void = () => {};
    apiGet.mockImplementation(
      () => new Promise((resolvePromise) => {
        resolve = resolvePromise;
      }),
    );
    renderPage();

    expect(await screen.findByRole('status')).toBeInTheDocument();
    resolve(PAGE);
    expect(await screen.findByText('Dilshod Rahimov')).toBeInTheDocument();
  });

  it('renders the event list with total count', async () => {
    renderPage();

    expect(await screen.findByText('Dilshod Rahimov')).toBeInTheDocument();
    const table = screen.getByRole('table');
    expect(within(table).getByText('Bloklash')).toBeInTheDocument();
    expect(within(table).getByText('Foydalanuvchi')).toBeInTheDocument();
    expect(screen.getByText('Jami 25 ta yozuv')).toBeInTheDocument();
    expect(apiGet).toHaveBeenCalledWith(
      expect.stringContaining('/admin/activity-log?page=0&size=20'),
    );
  });

  it('shows an empty state', async () => {
    apiGet.mockResolvedValue({ ...PAGE, items: [], totalElements: 0, totalPages: 0, hasNext: false });
    renderPage();

    expect(await screen.findByText('Yozuv topilmadi.')).toBeInTheDocument();
  });

  it('shows an error state with retry', async () => {
    apiGet.mockRejectedValueOnce(new Error('boom'));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(/yuklab bo‘lmadi/i);
    fireEvent.click(screen.getByRole('button', { name: /Qayta urinish/ }));
    expect(await screen.findByText('Dilshod Rahimov')).toBeInTheDocument();
  });

  it('sends every supported filter to the server', async () => {
    renderPage();
    await screen.findByText('Dilshod Rahimov');

    fireEvent.change(screen.getByLabelText('Aktor ID'), {
      target: { value: ACTOR.id },
    });
    fireEvent.change(screen.getByLabelText('Amal'), { target: { value: 'BLOCK_USER' } });
    fireEvent.change(screen.getByLabelText('Target turi'), { target: { value: 'USER' } });
    fireEvent.change(screen.getByLabelText('Target ID'), {
      target: { value: ENTRY.targetId },
    });
    fireEvent.change(screen.getByLabelText('Boshlanish sanasi'), {
      target: { value: '2026-01-01' },
    });
    fireEvent.change(screen.getByLabelText('Tugash sanasi'), {
      target: { value: '2026-01-31' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Filtrlash/ }));

    await waitFor(() => {
      const path = lastPath();
      expect(path).toContain(`actorId=${ACTOR.id}`);
      expect(path).toContain('action=BLOCK_USER');
      expect(path).toContain('targetType=USER');
      expect(path).toContain(`targetId=${ENTRY.targetId}`);
      expect(path).toContain('from=2026-01-01');
      expect(path).toContain('to=2026-01-31');
      expect(path).toContain('page=0');
    });
  });

  it('resets filters to the default query', async () => {
    renderPage();
    await screen.findByText('Dilshod Rahimov');

    fireEvent.change(screen.getByLabelText('Amal'), { target: { value: 'REJECT' } });
    fireEvent.click(screen.getByRole('button', { name: /Filtrlash/ }));
    await waitFor(() => expect(lastPath()).toContain('action=REJECT'));

    fireEvent.click(screen.getByRole('button', { name: /Tozalash/ }));

    await waitFor(() => {
      const path = lastPath();
      expect(path).not.toContain('action=');
      expect(path).toContain('page=0');
      expect(path).toContain('size=20');
    });
  });

  it('paginates and sorts on the server', async () => {
    renderPage();
    await screen.findByText('Dilshod Rahimov');

    const next = screen.getByRole('button', { name: /Keyingi/ });
    await waitFor(() => expect(next).toBeEnabled());
    fireEvent.click(next);
    await waitFor(() => expect(lastPath()).toContain('page=1'));

    fireEvent.change(screen.getByLabelText('Tartiblash'), {
      target: { value: 'createdAt,asc' },
    });
    await waitFor(() => expect(lastPath()).toContain('sort=createdAt%2Casc'));
  });

  it('opens the detail drawer with structured metadata', async () => {
    renderPage();
    await screen.findByText('Dilshod Rahimov');

    fireEvent.click(screen.getByRole('button', { name: 'Ko‘rish' }));

    const drawer = await screen.findByRole('dialog', { name: 'Yozuv tafsiloti' });
    expect(within(drawer).getByText(ENTRY.id)).toBeInTheDocument();
    expect(within(drawer).getByText('Oldingi holat')).toBeInTheDocument();
    expect(within(drawer).getByText('ACTIVE')).toBeInTheDocument();
    expect(within(drawer).getByText('Yangi holat')).toBeInTheDocument();
    expect(within(drawer).getByText('BLOCKED')).toBeInTheDocument();
  });

  it('shows a metadata placeholder when there is no metadata', async () => {
    apiGet.mockResolvedValue({ ...PAGE, items: [{ ...ENTRY, metadata: {} }] });
    renderPage();
    await screen.findByText('Dilshod Rahimov');

    fireEvent.click(screen.getByRole('button', { name: 'Ko‘rish' }));

    const drawer = await screen.findByRole('dialog', { name: 'Yozuv tafsiloti' });
    expect(within(drawer).getByText('Qo‘shimcha ma’lumot yo‘q.')).toBeInTheDocument();
  });

  it.each([
    [401, /Avtorizatsiya talab qilinadi/],
    [403, /ADMIN ruxsati kerak/],
  ])('maps a %s response to a clear message', async (status, message) => {
    apiGet.mockRejectedValue(new ApiClientError(status, 'X', 'server message'));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });
});
