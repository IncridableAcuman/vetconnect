import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App foundation', () => {
  it('renders VetConnect landing page with brand, navigation, hero, and three service cards', () => {
    window.history.pushState({}, '', '/');
    render(<App />);

    expect(screen.getAllByText('VetConnect').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('navigation', { name: 'Asosiy navigatsiya' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: /Chorva egalari, veterinarlar va bozor uchun yagona ishonchli platforma/i,
      }),
    ).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Veterinarlar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Veterinariya dorixonalari' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Chorva bozori' })).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  });

  it('renders NotFound page for unknown routes', () => {
    window.history.pushState({}, '', '/non-existent-route');
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Sahifa topilmadi' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Bosh sahifaga qaytish/i })).toHaveAttribute('href', '/');
  });
});
