import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAuthClientForTests } from '@/shared/api/apiClient';
import { App } from './App';

function ok<T>(data: T): Response {
  return new Response(
    JSON.stringify({
      success: true,
      data,
      timestamp: new Date().toISOString(),
      correlationId: 'app-test',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

function emptyPage() {
  return {
    items: [],
    page: 0,
    size: 3,
    totalElements: 0,
    totalPages: 0,
    hasNext: false,
    hasPrevious: false,
  };
}

beforeEach(() => {
  resetAuthClientForTests();
  window.history.pushState({}, '', '/');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ok(emptyPage())),
  );
});

afterEach(() => {
  resetAuthClientForTests();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('App foundation', () => {
  it('renders VetConnect landing page with brand, navigation, hero and sections', () => {
    render(<App />);

    expect(screen.getAllByText('VetConnect').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('navigation', { name: 'Asosiy navigatsiya' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: /VetConnect — chorvachilik uchun bitta platforma/i,
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole('heading', { level: 3, name: 'Malakali veterinarlar' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Veterinariya dorixonalari' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Chorva savdosi' }),
    ).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'VetConnect haqida' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bog‘lanish' })).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  });

  it('renders NotFound page for unknown routes', () => {
    window.history.pushState({}, '', '/non-existent-route');
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Sahifa topilmadi' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Bosh sahifaga qaytish/i })).toHaveAttribute('href', '/');
  });
});
