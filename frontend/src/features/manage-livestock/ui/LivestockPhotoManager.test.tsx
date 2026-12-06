import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LivestockPhotoManager } from './LivestockPhotoManager';

const apiPostForm = vi.fn(); const apiDelete = vi.fn(); const apiPut = vi.fn(); const apiPost = vi.fn(); const apiGetBlob = vi.fn();
vi.mock('@/shared/api/apiClient', async () => {
  const a = await vi.importActual<typeof import('@/shared/api/apiClient')>('@/shared/api/apiClient');
  return {
    ...a,
    apiPostForm: (...x: unknown[]) => apiPostForm(...x),
    apiDelete: (...x: unknown[]) => apiDelete(...x),
    apiPut: (...x: unknown[]) => apiPut(...x),
    apiPost: (...x: unknown[]) => apiPost(...x),
    apiGetBlob: (...x: unknown[]) => apiGetBlob(...x),
  };
});

function wrap(ui: React.ReactElement) {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
}

const PHOTOS = [
  { id: 'p1', url: '/x/p1', displayOrder: 0, primary: true },
  { id: 'p2', url: '/x/p2', displayOrder: 1, primary: false },
];

beforeEach(() => {
  apiPostForm.mockReset(); apiDelete.mockReset(); apiPut.mockReset(); apiPost.mockReset(); apiGetBlob.mockReset();
  apiGetBlob.mockResolvedValue(new Blob());
});

describe('LivestockPhotoManager', () => {
  it('shows photos, upload control, ordering + primary + remove', () => {
    wrap(<LivestockPhotoManager listingId="1" photos={PHOTOS} />);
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

  it('rejects an unsupported file type before calling the API', async () => {
    wrap(<LivestockPhotoManager listingId="1" photos={[]} />);
    fireEvent.change(screen.getByLabelText(/Rasm yuklash/), {
      target: { files: [new File(['x'], 'x.gif', { type: 'image/gif' })] },
    });
    expect(await screen.findByText(/faqat JPEG, PNG yoki WebP/)).toBeInTheDocument();
    expect(apiPostForm).not.toHaveBeenCalled();
  });

  it('rejects an oversized file before calling the API', async () => {
    wrap(<LivestockPhotoManager listingId="1" photos={[]} />);
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText(/Rasm yuklash/), { target: { files: [big] } });
    expect(await screen.findByText(/5 MB dan oshmasligi kerak/)).toBeInTheDocument();
    expect(apiPostForm).not.toHaveBeenCalled();
  });

  it('uploads a valid image through the real photo endpoint', async () => {
    apiPostForm.mockResolvedValue({ id: 'p3', url: '/x/p3', displayOrder: 0, primary: true });
    wrap(<LivestockPhotoManager listingId="1" photos={[]} />);
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'photo.png', { type: 'image/png' });

    fireEvent.change(screen.getByLabelText(/Rasm yuklash/), { target: { files: [file] } });

    await waitFor(() => expect(apiPostForm).toHaveBeenCalledTimes(1));
    expect(apiPostForm.mock.calls[0]?.[0]).toBe('/my/livestock/1/photos');
  });

  it('calls remove and primary endpoints for the owner', async () => {
    apiDelete.mockResolvedValue(undefined);
    apiPost.mockResolvedValue({ id: 'p2', url: '/x/p2', displayOrder: 1, primary: true });
    wrap(<LivestockPhotoManager listingId="1" photos={PHOTOS} />);

    fireEvent.click(screen.getByRole('button', { name: 'Asosiy qilish' }));
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/my/livestock/1/photos/p2/primary'));

    fireEvent.click(screen.getAllByRole('button', { name: 'O\'chirish' })[1]!);
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith('/my/livestock/1/photos/p2'));
  });
});
