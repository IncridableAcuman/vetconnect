import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { VetProfileForm } from './VetProfileForm';

const apiGet = vi.fn();
const apiPost = vi.fn();
const apiPut = vi.fn();

vi.mock('@/shared/api/apiClient', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/apiClient')>(
    '@/shared/api/apiClient',
  );
  return {
    ...actual,
    apiGet: (...args: unknown[]) => apiGet(...args),
    apiPost: (...args: unknown[]) => apiPost(...args),
    apiPut: (...args: unknown[]) => apiPut(...args),
  };
});

const REGION_ID = '22222222-2222-2222-2222-222222222222';
const DISTRICT_ID = '33333333-3333-3333-3333-333333333333';

beforeEach(() => {
  apiGet.mockReset();
  apiPost.mockReset();
  apiPut.mockReset();
  apiGet.mockImplementation((path: string) => {
    if (path.includes('/districts')) {
      return Promise.resolve([{ id: DISTRICT_ID, regionId: REGION_ID, code: 'TK', nameUz: 'Toshkent shahri', nameRu: null }]);
    }
    return Promise.resolve([{ id: REGION_ID, code: 'UZ-TK', nameUz: 'Toshkent', nameRu: null }]);
  });
});

describe('VetProfileForm', () => {
  it('shows clear validation messages for required fields', async () => {
    renderWithProviders(<VetProfileForm mode="create" />);

    fireEvent.click(screen.getByRole('button', { name: 'Profil yaratish' }));

    expect(await screen.findByText('Ism kiritilishi shart')).toBeInTheDocument();
    expect(screen.getByText('Familiya kiritilishi shart')).toBeInTheDocument();
    expect(screen.getByText('Kasbiy unvon kiritilishi shart')).toBeInTheDocument();
    expect(screen.getByText('Mutaxassislik kiritilishi shart')).toBeInTheDocument();
    expect(screen.getByText('Telefon raqami kiritilishi shart')).toBeInTheDocument();
    expect(screen.getByText('Manzil kiritilishi shart')).toBeInTheDocument();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('rejects negative experience', async () => {
    renderWithProviders(<VetProfileForm mode="create" />);
    fireEvent.change(screen.getByLabelText('Tajriba (yil)'), { target: { value: '-5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Profil yaratish' }));
    expect(await screen.findByText(/0 dan kichik bo'lishi mumkin emas/)).toBeInTheDocument();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('submits a valid profile via create endpoint', async () => {
    apiPost.mockResolvedValue({ id: 'x', approvalStatus: 'PENDING' });
    renderWithProviders(<VetProfileForm mode="create" />);

    fireEvent.change(screen.getByLabelText('Ism'), { target: { value: 'Sardor' } });
    fireEvent.change(screen.getByLabelText('Familiya'), { target: { value: 'Rahimov' } });
    fireEvent.change(screen.getByLabelText('Kasbiy unvon'), { target: { value: 'Dr. vet. med.' } });
    fireEvent.change(screen.getByLabelText('Mutaxassislik'), { target: { value: 'Cattle' } });
    fireEvent.change(screen.getByLabelText('Tajriba (yil)'), { target: { value: '8' } });
    fireEvent.change(screen.getByLabelText('Telefon'), { target: { value: '+998901234567' } });
    fireEvent.change(screen.getByLabelText('Manzil'), { target: { value: '12 Navoi street' } });

    // select region then district
    const regionSelect = screen.getByLabelText('Viloyat');
    await screen.findByText('Toshkent', { selector: 'option' });
    fireEvent.change(regionSelect, { target: { value: REGION_ID } });
    const districtOption = await screen.findByText('Toshkent shahri', { selector: 'option' });
    fireEvent.change(screen.getByLabelText('Tuman'), { target: { value: (districtOption as HTMLOptionElement).value } });

    fireEvent.click(screen.getByRole('button', { name: 'Profil yaratish' }));

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith(
        '/provider/veterinary-profile',
        expect.objectContaining({
          firstName: 'Sardor',
          lastName: 'Rahimov',
          professionalTitle: 'Dr. vet. med.',
          specialization: 'Cattle',
          experienceYears: 8,
          phone: '+998901234567',
          regionId: REGION_ID,
          districtId: DISTRICT_ID,
          address: '12 Navoi street',
        }),
      );
    });

    // no moderation fields sent
    const sent = apiPost.mock.calls[0]?.[1];
    expect(sent).not.toHaveProperty('approvalStatus');
    expect(sent).not.toHaveProperty('providerUserId');
  });
});
