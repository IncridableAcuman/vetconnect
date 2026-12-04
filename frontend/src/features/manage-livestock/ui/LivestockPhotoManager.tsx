import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  livestockQueryKeys,
  removeLivestockPhoto,
  reorderLivestockPhotos,
  setPrimaryLivestockPhoto,
  uploadLivestockPhoto,
  type LivestockPhoto,
} from '@/entities/livestock';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';

const ACCEPT = 'image/jpeg,image/png,image/webp';
const MAX_PHOTOS = 5;

/** Owner-only photo upload + management (≤5, ordering, primary). */
export function LivestockPhotoManager({ listingId, photos }: { listingId: string; photos: LivestockPhoto[] }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const ordered = [...photos].sort((a, b) => a.displayOrder - b.displayOrder);

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: livestockQueryKeys.myListings });
    await queryClient.invalidateQueries({ queryKey: livestockQueryKeys.all });
  };

  const upload = useMutation({
    mutationFn: (file: File) => uploadLivestockPhoto(listingId, file),
    onSuccess: invalidate,
    onError: (e) => setError(e instanceof ApiClientError ? e.message : 'Rasmni yuklashda xatolik yuz berdi.'),
  });
  const remove = useMutation({ mutationFn: (photoId: string) => removeLivestockPhoto(listingId, photoId), onSuccess: invalidate });
  const reorder = useMutation({ mutationFn: (ids: string[]) => reorderLivestockPhotos(listingId, ids), onSuccess: invalidate });
  const setPrimary = useMutation({ mutationFn: (photoId: string) => setPrimaryLivestockPhoto(listingId, photoId), onSuccess: invalidate });

  const move = (photoId: string, dir: -1 | 1) => {
    const ids = ordered.map((p) => p.id);
    const i = ids.indexOf(photoId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    const tmp = ids[i]!; ids[i] = ids[j]!; ids[j] = tmp;
    reorder.mutate(ids);
  };

  return (
    <div className="space-y-3 rounded-md border p-3">
      <p className="text-sm font-medium">Rasmlar ({ordered.length}/{MAX_PHOTOS})</p>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {ordered.length < MAX_PHOTOS ? (
        <label className="inline-flex cursor-pointer items-center rounded-md border px-3 py-2 text-sm hover:bg-muted">
          Rasm yuklash
          <input
            type="file"
            accept={ACCEPT}
            className="sr-only"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ''; }}
          />
        </label>
      ) : <p className="text-xs text-muted-foreground">Maksimal 5 rasm.</p>}

      <div className="grid gap-2 sm:grid-cols-2">
        {ordered.map((p) => (
          <div key={p.id} className="rounded-md border p-2 text-xs">
            <img src={p.url} alt="" className="h-24 w-full rounded object-cover" />
            <div className="mt-1 flex flex-wrap gap-1">
              <Button type="button" size="sm" variant="outline" onClick={() => move(p.id, -1)}>↑</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => move(p.id, 1)}>↓</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setPrimary.mutate(p.id)}>{p.primary ? 'Asosiy' : 'Asosiy qilish'}</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => remove.mutate(p.id)}>O'chirish</Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
