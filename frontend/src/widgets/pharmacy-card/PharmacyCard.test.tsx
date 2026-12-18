import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Pharmacy } from '@/entities/pharmacy';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { PharmacyCard } from './PharmacyCard';

const PHARMACY: Pharmacy = {
  id: '11111111-1111-1111-1111-111111111111',
  name: 'Markaziy veterinariya dorixonasi',
  description: 'Keng assortimentdagi veterinariya dorixonasi',
  phone: '+998901234567',
  regionId: '22222222-2222-2222-2222-222222222222',
  regionNameUz: 'Toshkent',
  districtId: '33333333-3333-3333-3333-333333333333',
  districtNameUz: 'Chilonzor',
  address: '12 Navoi street',
  workingHours: '09:00-21:00',
};

describe('PharmacyCard', () => {
  it('renders public pharmacy contact, location, working hours and detail link', () => {
    renderWithProviders(<PharmacyCard pharmacy={PHARMACY} />);

    expect(screen.getByRole('heading', { name: PHARMACY.name })).toBeInTheDocument();
    expect(screen.getByText(PHARMACY.description!)).toBeInTheDocument();
    expect(screen.getByText('Toshkent, Chilonzor, 12 Navoi street')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: PHARMACY.phone })).toHaveAttribute(
      'href',
      `tel:${PHARMACY.phone}`,
    );
    expect(screen.getByText(/09:00-21:00/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "Ko'rish" })).toHaveAttribute(
      'href',
      `/pharmacies/${PHARMACY.id}`,
    );
    expect(screen.queryByText(/ombor|savat|buyurtma/i)).not.toBeInTheDocument();
  });

  it('keeps the fallback icon when optional public fields are missing', () => {
    renderWithProviders(
      <PharmacyCard
        pharmacy={{
          ...PHARMACY,
          description: null,
          phone: '',
          regionNameUz: null,
          workingHours: '',
        }}
      />,
    );

    expect(screen.getByRole('heading', { name: PHARMACY.name })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '' })).not.toBeInTheDocument();
    expect(screen.getByText('Chilonzor, 12 Navoi street')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "Ko'rish" })).toHaveAttribute(
      'href',
      `/pharmacies/${PHARMACY.id}`,
    );
  });
});
