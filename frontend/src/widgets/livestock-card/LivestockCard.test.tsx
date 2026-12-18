import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Livestock } from '@/entities/livestock';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { LivestockCard, formatRelativeTime } from './LivestockCard';

const LISTING: Livestock = {
  id: '55555555-5555-5555-5555-555555555555',
  title: 'Sog‘lom simmental buqa',
  description: 'Tasdiqlangan e’lon',
  livestockType: 'CATTLE',
  breed: 'Simmental',
  gender: 'MALE',
  ageInMonths: 30,
  weightKg: 520,
  quantity: 1,
  price: 25_000_000,
  currency: 'UZS',
  regionId: '22222222-2222-2222-2222-222222222222',
  regionNameUz: 'Toshkent',
  districtId: '33333333-3333-3333-3333-333333333333',
  districtNameUz: 'Chilonzor',
  address: 'Fermer bozori',
  contactPhone: '+998935556677',
  listingStatus: 'ACTIVE',
  photos: [{ id: 'photo-1', url: '/api/v1/livestock/1/photos/1', displayOrder: 0, primary: true }],
  createdAt: '2026-12-03T06:55:00Z',
  updatedAt: '2026-12-03T06:55:00Z',
};

describe('LivestockCard', () => {
  it('shows the price in UZS, the region and a link to the public detail route', () => {
    renderWithProviders(<LivestockCard listing={LISTING} />);

    expect(screen.getByText(/25[.\s]?000[.\s]?000 UZS/)).toBeInTheDocument();
    expect(screen.getByText('Toshkent, Chilonzor')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "Ko'rish" })).toHaveAttribute(
      'href',
      `/livestock/${LISTING.id}`,
    );
  });

  it('falls back to the placeholder asset when the photo cannot load', () => {
    renderWithProviders(<LivestockCard listing={LISTING} />);

    const image = screen.getByRole('img', { name: LISTING.title });
    fireEvent.error(image);

    const fallback = document.querySelector('img[src="/images/livestock-placeholder.svg"]');
    expect(fallback).not.toBeNull();
  });

  it('formats relative creation time', () => {
    const now = new Date('2026-12-18T12:00:00Z');
    expect(formatRelativeTime('2026-12-18T10:00:00Z', now)).toBe('2 soat oldin');
    expect(formatRelativeTime('2026-12-11T12:00:00Z', now)).toBe('1 hafta oldin');
  });
});
