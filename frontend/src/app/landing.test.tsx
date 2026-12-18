import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Livestock } from '@/entities/livestock';
import type { Pharmacy } from '@/entities/pharmacy';
import type { Veterinarian } from '@/entities/veterinarian';
import { resetAuthClientForTests } from '@/shared/api/apiClient';
import { LanguageProvider } from '@/shared/i18n';
import { createTestQueryClient } from '@/shared/lib/test-utils';
import { HomePage } from '@/pages/home/HomePage';
import { App } from './App';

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

const PHARMACY: Pharmacy = {
  id: '44444444-4444-4444-4444-444444444444',
  name: 'VetApteka Chilonzor',
  description: 'Veterinariya dorixonasi',
  phone: '+998712345678',
  regionId: VET.regionId,
  regionNameUz: 'Toshkent',
  districtId: VET.districtId,
  districtNameUz: 'Chilonzor',
  address: '5 Bunyodkor avenue',
  workingHours: '09:00–19:00',
};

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
  regionId: VET.regionId,
  regionNameUz: 'Toshkent',
  districtId: VET.districtId,
  districtNameUz: 'Chilonzor',
  address: 'Fermer bozori',
  contactPhone: '+998935556677',
  listingStatus: 'ACTIVE',
  photos: [],
  createdAt: '2026-12-03T06:55:00Z',
  updatedAt: '2026-12-03T06:55:00Z',
};

function pageOf<T>(items: T[], totalElements = items.length) {
  return {
    items,
    page: 0,
    size: 3,
    totalElements,
    totalPages: totalElements ? 1 : 0,
    hasNext: false,
    hasPrevious: false,
  };
}

function ok<T>(data: T): Response {
  return new Response(
    JSON.stringify({
      success: true,
      data,
      timestamp: new Date().toISOString(),
      correlationId: 'landing-test',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

type Resource = 'veterinarians' | 'pharmacies' | 'livestock';

interface FetchOptions {
  fail?: Resource[];
  pending?: boolean;
  empty?: boolean;
}

function installFetch(options: FetchOptions = {}) {
  const { fail = [], pending = false, empty = false } = options;

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL): Promise<Response> => {
      if (pending) {
        return new Promise<Response>(() => {});
      }

      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      const { pathname } = new URL(url);

      const resource: Resource | null = pathname.includes('/veterinarians')
        ? 'veterinarians'
        : pathname.includes('/pharmacies')
          ? 'pharmacies'
          : pathname.includes('/livestock')
            ? 'livestock'
            : null;

      if (resource && fail.includes(resource)) {
        throw new Error(`${resource} unavailable`);
      }

      // Detail endpoints are fetched after navigating from a card.
      if (/\/veterinarians\/[^/]+$/.test(pathname)) return ok(VET);
      if (/\/pharmacies\/[^/]+$/.test(pathname)) return ok(PHARMACY);
      if (/\/livestock\/[^/]+$/.test(pathname)) return ok(LISTING);

      if (pathname.includes('/locations')) return ok([]);

      if (pathname.endsWith('/veterinarians')) {
        return ok(empty ? pageOf<Veterinarian>([]) : pageOf([VET], 17));
      }
      if (pathname.endsWith('/pharmacies')) {
        return ok(empty ? pageOf<Pharmacy>([]) : pageOf([PHARMACY], 6));
      }
      if (pathname.endsWith('/livestock')) {
        return ok(empty ? pageOf<Livestock>([]) : pageOf([LISTING], 9));
      }

      return ok([]);
    }),
  );
}

function renderLanding() {
  window.history.pushState({}, '', '/');
  return render(<App />);
}

function renderHomePage() {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <MemoryRouter initialEntries={['/']}>
          <HomePage />
        </MemoryRouter>
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

function desktopNav() {
  return screen.getByRole('navigation', { name: 'Asosiy navigatsiya' });
}

function expectNoPlaceholderLinks() {
  const links = Array.from(document.querySelectorAll('a'));
  for (const link of links) {
    expect(link.getAttribute('href')).not.toBe('#');
    expect(link.getAttribute('href')).not.toBe('');
    expect(link.getAttribute('href')).not.toMatch(/undefined/);
  }
}

beforeEach(() => {
  resetAuthClientForTests();
  window.localStorage.clear();
  installFetch();
});

afterEach(() => {
  resetAuthClientForTests();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('landing page sections', () => {
  it('renders all navigation anchor targets', () => {
    renderLanding();

    for (const id of ['xizmatlar', 'veterinarlar', 'dorixonalar', 'chorva-elonlari', 'haqida', 'boglanish']) {
      expect(document.getElementById(id)).not.toBeNull();
    }
    expect(
      screen.getByRole('heading', { name: 'VetConnect haqida' }),
    ).toBeInTheDocument();
  });

  it('renders real approved veterinarians, pharmacies and livestock from the API', async () => {
    renderLanding();

    expect(
      await screen.findByRole('heading', { name: 'Sardor Rahimov' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Batafsil' })).toHaveAttribute(
      'href',
      `/veterinarians/${VET.id}`,
    );
    expect(screen.getByText('Dr. vet. med.')).toBeInTheDocument();
    expect(screen.getByText(/8 yil/)).toBeInTheDocument();

    const detailLinks = screen.getAllByRole('link', { name: "Ko'rish" });
    expect(detailLinks[0]).toHaveAttribute('href', `/pharmacies/${PHARMACY.id}`);
    expect(detailLinks[1]).toHaveAttribute('href', `/livestock/${LISTING.id}`);
    expect(screen.getByText(/09:00–19:00/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: PHARMACY.name })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: LISTING.title })).toBeInTheDocument();
    expect(screen.getByText(/Simmental/)).toBeInTheDocument();
    expect(screen.getByText(/25[.\s]?000[.\s]?000 UZS/)).toBeInTheDocument();

    // Real totals replace the old hardcoded statistics.
    expect(screen.getByText('17')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByText('9')).toBeInTheDocument();
  });

  it('links each section CTA to its public directory', async () => {
    renderLanding();
    await screen.findByRole('heading', { name: 'Sardor Rahimov' });

    expect(screen.getByRole('link', { name: /Barcha veterinarlar/ })).toHaveAttribute(
      'href',
      '/veterinarians',
    );
    expect(screen.getByRole('link', { name: /Barcha dorixonalar/ })).toHaveAttribute(
      'href',
      '/pharmacies',
    );
    const marketplaceLinks = screen.getAllByRole('link', { name: /Chorva bozori/ });
    expect(marketplaceLinks.length).toBeGreaterThan(0);
    for (const link of marketplaceLinks) {
      expect(link).toHaveAttribute('href', '/livestock');
    }
  });

  it('opens a veterinarian detail page when a card is clicked', async () => {
    renderLanding();

    fireEvent.click(await screen.findByRole('link', { name: 'Batafsil' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sardor Rahimov' }),
    ).toBeInTheDocument();
  });

  it('does not render fake contact details or placeholder links', async () => {
    renderLanding();
    await screen.findByRole('heading', { name: 'Sardor Rahimov' });

    const contact = document.getElementById('boglanish');
    expect(contact).not.toBeNull();
    expect(
      within(contact as HTMLElement).getByRole('heading', { name: 'Bog‘lanish' }),
    ).toBeInTheDocument();
    expect(
      within(contact as HTMLElement).getByText('Aloqa ma’lumotlari hali e’lon qilinmagan'),
    ).toBeInTheDocument();

    // No phone, email or social contact details are fabricated in the contact
    // section; only real record contact data (directory cards) may use tel:.
    expect((contact as HTMLElement).querySelectorAll('a[href^="tel:"]')).toHaveLength(0);
    expect((contact as HTMLElement).querySelectorAll('a[href^="mailto:"]')).toHaveLength(0);
    expectNoPlaceholderLinks();
  });
});

describe('landing navigation', () => {
  it('logo returns to the homepage from another route', async () => {
    window.history.pushState({}, '', '/livestock');
    render(<App />);
    await screen.findByRole('heading', { name: 'Chorva bozori' });

    fireEvent.click(screen.getByRole('link', { name: 'VetConnect — Bosh sahifa' }));

    expect(
      await screen.findByRole('heading', {
        name: /VetConnect — chorvachilik uchun bitta platforma/i,
      }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
  });

  it('logo scrolls to the top in place when already on the landing page', () => {
    renderLanding();
    vi.mocked(window.scrollTo).mockClear();

    fireEvent.click(screen.getByRole('link', { name: 'VetConnect — Bosh sahifa' }));

    expect(window.scrollTo).toHaveBeenCalled();
    expect(window.location.pathname).toBe('/');
  });

  it('every navigation item scrolls to its landing section', async () => {
    renderLanding();
    await screen.findByRole('heading', { name: 'Sardor Rahimov' });

    const targets: Array<[string, string]> = [
      ['Veterinarlar', 'veterinarlar'],
      ['Dorixonalar', 'dorixonalar'],
      ['Chorva e’lonlari', 'chorva-elonlari'],
      ['Haqqida', 'haqida'],
      ['Bog‘lanish', 'boglanish'],
    ];

    for (const [label, id] of targets) {
      fireEvent.click(within(desktopNav()).getByRole('link', { name: label }));
      expect(window.location.hash).toBe(`#${id}`);
      expect(document.getElementById(id)).not.toBeNull();
    }

    fireEvent.click(within(desktopNav()).getByRole('link', { name: 'Bosh sahifa' }));
    expect(window.location.hash).toBe('');
  });

  it('navigates to an anchor from another route', async () => {
    window.history.pushState({}, '', '/livestock');
    render(<App />);
    await screen.findByRole('heading', { name: 'Chorva bozori' });

    fireEvent.click(within(desktopNav()).getByRole('link', { name: 'Dorixonalar' }));

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Kerakli dorixonani oson toping' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(window.location.hash).toBe('#dorixonalar'));
    expect(window.location.pathname).toBe('/');
  });

  it('opens and closes the mobile menu and closes it after choosing a section', async () => {
    renderLanding();

    fireEvent.click(screen.getByRole('button', { name: 'Menyuni ochish' }));
    expect(screen.getAllByRole('navigation', { name: 'Asosiy navigatsiya' })).toHaveLength(2);

    const mobileNav = screen.getAllByRole('navigation', { name: 'Asosiy navigatsiya' })[1]!;
    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Haqqida' }));

    expect(screen.getAllByRole('navigation', { name: 'Asosiy navigatsiya' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Menyuni ochish' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#haqida');
  });
});

describe('landing section API states', () => {
  it('shows a loading skeleton for every section', () => {
    installFetch({ pending: true });
    renderHomePage();

    expect(screen.getByRole('status', { name: 'Veterinarlar yuklanmoqda' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Dorixonalar yuklanmoqda' })).toBeInTheDocument();
    expect(
      screen.getByRole('status', { name: 'Chorva e’lonlari yuklanmoqda' }),
    ).toBeInTheDocument();
  });

  it('shows independent error states with retry actions', async () => {
    installFetch({ fail: ['veterinarians', 'pharmacies', 'livestock'] });
    renderHomePage();

    expect(
      await screen.findByText('Veterinarlar ma’lumotlarini yuklab bo‘lmadi.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Dorixonalar ma’lumotlarini yuklab bo‘lmadi.')).toBeInTheDocument();
    expect(screen.getByText('Chorva e’lonlarini yuklab bo‘lmadi.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Qayta urinish' })).toHaveLength(3);
  });

  it('keeps other sections working when one API fails', async () => {
    installFetch({ fail: ['veterinarians'] });
    renderHomePage();

    expect(
      await screen.findByText('Veterinarlar ma’lumotlarini yuklab bo‘lmadi.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: PHARMACY.name })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: LISTING.title })).toBeInTheDocument();
  });

  it('shows helpful empty states with directory links', async () => {
    installFetch({ empty: true });
    renderHomePage();

    expect(await screen.findByText('Hozircha tasdiqlangan veterinar yo‘q')).toBeInTheDocument();
    expect(screen.getByText('Hozircha tasdiqlangan dorixona yo‘q')).toBeInTheDocument();
    expect(screen.getByText('Hozircha e’lonlar mavjud emas')).toBeInTheDocument();

    const emptyLinks = screen.getAllByRole('link', { name: /katalogi|Chorva e’lonlari/ });
    expect(emptyLinks.length).toBeGreaterThanOrEqual(3);
  });

  it('retries a failed section request', async () => {
    installFetch({ fail: ['veterinarians'] });
    renderHomePage();

    await screen.findByText('Veterinarlar ma’lumotlarini yuklab bo‘lmadi.');
    installFetch();

    fireEvent.click(screen.getAllByRole('button', { name: 'Qayta urinish' })[0]!);

    expect(await screen.findByRole('heading', { name: 'Sardor Rahimov' })).toBeInTheDocument();
  });
});
