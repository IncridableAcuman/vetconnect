import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { LivestockPhotoManager } from './LivestockPhotoManager';

vi.mock('@/shared/api/apiClient', async () => { const a = await vi.importActual<typeof import('@/shared/api/apiClient')>('@/shared/api/apiClient'); return { ...a, apiPostForm: vi.fn(), apiDelete: vi.fn(), apiPut: vi.fn(), apiPost: vi.fn() }; });

function wrap(ui: React.ReactElement) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
}

describe('LivestockPhotoManager', () => {
  it('shows photos, upload control, ordering + primary + remove', () => {
    wrap(<LivestockPhotoManager listingId="1" photos={[
      { id: 'p1', url: '/x/p1', displayOrder: 0, primary: true },
      { id: 'p2', url: '/x/p2', displayOrder: 1, primary: false },
    ]} />);
    expect(screen.getByText('Rasmlar (2/5)')).toBeInTheDocument();
    expect(screen.getByLabelText(/Rasm yuklash/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'O\'chirish' })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Asosiy' })).toBeInTheDocument();
  });

  it('hides upload at max 5', () => {
    wrap(<LivestockPhotoManager listingId="1" photos={[0,1,2,3,4].map((i) => ({ id: 'p'+i, url: '/x', displayOrder: i, primary: i===0 }))} />);
    expect(screen.getByText('Rasmlar (5/5)')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Rasm yuklash/)).not.toBeInTheDocument();
    expect(screen.getByText('Maksimal 5 rasm.')).toBeInTheDocument();
  });
});
