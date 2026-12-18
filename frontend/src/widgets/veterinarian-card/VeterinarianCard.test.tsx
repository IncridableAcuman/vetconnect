import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Veterinarian } from '@/entities/veterinarian';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { VeterinarianCard } from './VeterinarianCard';

const VET: Veterinarian = {
  id: '11111111-1111-1111-1111-111111111111',
  firstName: 'Sardor',
  lastName: 'Rahimov',
  professionalTitle: 'Dr. vet. med.',
  specialization: 'Cattle',
  experienceYears: 8,
  education: 'Tashkent Veterinary Institute',
  description: 'Experienced cattle veterinarian',
  phone: '+998901234567',
  regionId: '22222222-2222-2222-2222-222222222222',
  regionNameUz: 'Toshkent',
  districtId: '33333333-3333-3333-3333-333333333333',
  districtNameUz: 'Chilonzor',
  address: '12 Navoi street',
};

describe('VeterinarianCard', () => {
  it('renders only public veterinarian fields and links to the detail route', () => {
    renderWithProviders(<VeterinarianCard veterinarian={VET} />);

    expect(screen.getByRole('heading', { name: 'Sardor Rahimov' })).toBeInTheDocument();
    expect(screen.getByText('Dr. vet. med.')).toBeInTheDocument();
    expect(screen.getByText('Cattle')).toBeInTheDocument();
    expect(screen.getByText('Toshkent, Chilonzor, 12 Navoi street')).toBeInTheDocument();
    expect(screen.getByText('8 yil tajriba')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+998901234567' })).toHaveAttribute(
      'href',
      'tel:+998901234567',
    );
    expect(screen.getByRole('link', { name: 'Batafsil' })).toHaveAttribute(
      'href',
      `/veterinarians/${VET.id}`,
    );
    expect(screen.queryByText(/reyting|rating/i)).not.toBeInTheDocument();
  });

  it('uses an icon avatar fallback instead of a question mark when names are missing', () => {
    renderWithProviders(
      <VeterinarianCard
        veterinarian={{ ...VET, firstName: '', lastName: '', regionNameUz: null }}
      />,
    );

    expect(screen.queryByText('?')).not.toBeInTheDocument();
    expect(screen.getByText('Chilonzor, 12 Navoi street')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Batafsil' })).toHaveAttribute(
      'href',
      `/veterinarians/${VET.id}`,
    );
  });
});
