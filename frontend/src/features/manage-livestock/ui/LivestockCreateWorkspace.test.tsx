import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LivestockOwner } from '@/entities/livestock';
import { ApiClientError } from '@/shared/api/apiClient';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { LivestockCreateWorkspace } from './LivestockCreateWorkspace';

const apiGet = vi.fn();
const apiPost = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>('@/shared/api/apiClient');
  return {
    ...actual,
    apiGet: (...args: unknown[]) => apiGet(...args),
    apiPost: (...args: unknown[]) => apiPost(...args),
  };
});

vi.mock('@/app/providers/AuthProvider', () => ({
  useAuth: () => ({ user: { phoneNumber: '+998901234567' }, status: 'authenticated' }),
}));

const REGIONS = [
  { id: 'r1', code: 'TK', nameUz: 'Toshkent', nameRu: null },
  { id: 'r2', code: 'NV', nameUz: 'Navoiy', nameRu: null },
];
const DISTRICTS = [
  { id: 'd1', regionId: 'r1', code: 'CH', nameUz: 'Chilonzor', nameRu: null },
  { id: 'd2', regionId: 'r1', code: 'YK', nameUz: 'Yunusobod', nameRu: null },
];

const CREATED: LivestockOwner = {
  id: 'listing-1', ownerUserId: 'owner-1', title: 'Sog‘lom sigir', description: 'Tavsif',
  livestockType: 'CATTLE', breed: 'Holstein', gender: 'FEMALE', ageInMonths: 24, weightKg: 400,
  quantity: 2, price: 12000000, currency: 'UZS', regionId: 'r1', districtId: 'd1', address: null,
  contactPhone: '+998901234567', moderationStatus: 'PENDING', listingStatus: 'ACTIVE',
  rejectionReason: null, photos: [], createdAt: '2026-12-06T00:00:00Z', updatedAt: '2026-12-06T00:00:00Z',
};

beforeEach(() => {
  apiGet.mockReset();
  apiPost.mockReset();
  apiGet.mockImplementation((path: string) => {
    if (path === '/locations/regions') return Promise.resolve(REGIONS);
    if (path.includes('/districts')) return Promise.resolve(path.includes('/r1/') ? DISTRICTS : []);
    if (path.startsWith('/my/livestock/')) return Promise.resolve({ ...CREATED, photos: [] });
    return Promise.reject(new Error(`unexpected GET ${path}`));
  });
  apiPost.mockResolvedValue(CREATED);
});

function renderWorkspace(onCreated = vi.fn(), onCancel = vi.fn()) {
  renderWithProviders(<LivestockCreateWorkspace onCreated={onCreated} onCancel={onCancel} />, { route: '/profile/listings' });
  return { onCreated, onCancel };
}

function fillRequiredFields() {
  fireEvent.change(screen.getByLabelText(/Sarlavha/), { target: { value: 'Sog‘lom sigir' } });
  fireEvent.change(screen.getByLabelText(/Tavsif/), { target: { value: 'Yaxshi chorva' } });
  fireEvent.change(screen.getByLabelText(/Soni/), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText(/Narx/), { target: { value: '12000000' } });
}

async function selectRegionAndDistrict() {
  await screen.findByRole('option', { name: 'Toshkent' });
  fireEvent.change(screen.getByRole('combobox', { name: /Viloyat/ }), { target: { value: 'r1' } });
  await screen.findByRole('option', { name: 'Chilonzor' });
  fireEvent.change(screen.getByRole('combobox', { name: /Tuman/ }), { target: { value: 'd1' } });
}

describe('LivestockCreateWorkspace', () => {
  it('renders the premium layout: breadcrumb, sections, preview and honest moderation note', () => {
    renderWorkspace();

    expect(screen.getByRole('heading', { name: 'Yangi chorva e’loni' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toHaveTextContent('Bosh panel');
    expect(screen.getByRole('heading', { name: 'Asosiy ma’lumotlar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Chorva haqida' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Narx va savdo' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Joylashuv' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Aloqa ma’lumotlari' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Chorva rasmlari' })).toBeInTheDocument();
    expect(screen.getByText('Qoralama')).toBeInTheDocument();
    expect(screen.getByText(/Darhol e’lon qilinishiga kafolat yo‘q/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Telefon raqami/)).toHaveValue('+998901234567');
  });

  it('shows field-level validation errors instead of submitting an empty form', async () => {
    renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: /E’lon yaratish/ }));

    expect(await screen.findByText('Sarlavha kiritilishi shart')).toBeInTheDocument();
    expect(screen.getByText('Tavsif kiritilishi shart')).toBeInTheDocument();
    expect(screen.getByText('Soni kiritilishi shart')).toBeInTheDocument();
    expect(screen.getByText('Narx kiritilishi shart')).toBeInTheDocument();
    expect(screen.getByText('Viloyat tanlanishi shart')).toBeInTheDocument();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('loads districts for the selected region and clears an incompatible district on region change', async () => {
    renderWorkspace();
    const regionSelect = screen.getByRole('combobox', { name: /Viloyat/ });
    const districtSelect = screen.getByRole('combobox', { name: /Tuman/ });

    expect(districtSelect).toBeDisabled();
    await screen.findByRole('option', { name: 'Toshkent' });
    fireEvent.change(regionSelect, { target: { value: 'r1' } });
    await screen.findByRole('option', { name: 'Chilonzor' });
    fireEvent.change(districtSelect, { target: { value: 'd1' } });
    expect(districtSelect).toHaveValue('d1');

    fireEvent.change(regionSelect, { target: { value: 'r2' } });
    await waitFor(() => expect(districtSelect).toHaveValue(''));
  });

  it('creates the listing with no owner/moderation fields, then uploads photos for the created listing', async () => {
    const { onCreated } = renderWorkspace();
    fillRequiredFields();
    await selectRegionAndDistrict();

    fireEvent.click(screen.getByRole('button', { name: /E’lon yaratish/ }));

    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(1));
    const [path, payload] = apiPost.mock.calls[0] as [string, Record<string, unknown>];
    expect(path).toBe('/my/livestock');
    expect(payload).toMatchObject({
      title: 'Sog‘lom sigir', quantity: 2, price: 12000000, currency: 'UZS',
      regionId: 'r1', districtId: 'd1', contactPhone: '+998901234567',
    });
    expect(payload).not.toHaveProperty('ownerUserId');
    expect(payload).not.toHaveProperty('moderationStatus');

    expect(await screen.findByText('E’lon muvaffaqiyatli yaratildi')).toBeInTheDocument();
    expect(screen.getByText('Rasmlar (0/5)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yakunlash' }));
    expect(onCreated).toHaveBeenCalledWith(CREATED);
  });

  it('keeps entered values and shows the server error when creation fails', async () => {
    apiPost.mockRejectedValue(new ApiClientError(400, 'VALIDATION_ERROR', 'Server rad etdi', undefined, [
      { field: 'title', message: 'Sarlavha band' },
    ]));
    renderWorkspace();
    fillRequiredFields();
    await selectRegionAndDistrict();

    fireEvent.click(screen.getByRole('button', { name: /E’lon yaratish/ }));

    expect(await screen.findByText('Server rad etdi')).toBeInTheDocument();
    expect(screen.getByText('Sarlavha band')).toBeInTheDocument();
    expect(screen.getByLabelText(/Sarlavha/)).toHaveValue('Sog‘lom sigir');
  });

  it('prevents duplicate submissions while the request is pending', async () => {
    let resolveCreate: (value: LivestockOwner) => void = () => {};
    apiPost.mockImplementation(() => new Promise<LivestockOwner>((resolve) => { resolveCreate = resolve; }));
    renderWorkspace();
    fillRequiredFields();
    await selectRegionAndDistrict();

    const submit = screen.getByRole('button', { name: /E’lon yaratish/ });
    fireEvent.click(submit);
    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(1));
    fireEvent.click(submit);
    expect(apiPost).toHaveBeenCalledTimes(1);
    resolveCreate(CREATED);
    expect(await screen.findByText('E’lon muvaffaqiyatli yaratildi')).toBeInTheDocument();
  });

  it('asks for confirmation before discarding a dirty form', async () => {
    const { onCancel } = renderWorkspace();
    fireEvent.change(screen.getByLabelText(/Sarlavha/), { target: { value: 'Yarim tayyor' } });

    fireEvent.click(screen.getByRole('button', { name: /Bekor qilish/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('E’lonni bekor qilasizmi?')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Davom etish' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onCancel).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Bekor qilish/ }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Bekor qilish' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
