import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type DragEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  Loader2,
  Star,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  LivestockPhotoImage,
  livestockQueryKeys,
  removeLivestockPhoto,
  reorderLivestockPhotos,
  setPrimaryLivestockPhoto,
  uploadLivestockPhoto,
  type LivestockPhoto,
} from '@/entities/livestock';
import { ApiClientError } from '@/shared/api/apiClient';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

const ACCEPT = 'image/jpeg,image/png,image/webp';
const MAX_PHOTOS = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function validateFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return `${file.name}: faqat JPEG, PNG yoki WebP formatlari qabul qilinadi.`;
  }
  if (file.size === 0) {
    return `${file.name}: fayl bo‘sh.`;
  }
  if (file.size > MAX_BYTES) {
    return `${file.name}: hajmi 5 MB dan oshmasligi kerak.`;
  }
  return null;
}

/**
 * Owner-only photo upload + management (≤5, ordering, primary). Binary content
 * goes through the real backend photo API - never base64 in listing metadata -
 * and storage keys are never exposed to the UI.
 */
export function LivestockPhotoManager({ listingId, photos }: { listingId: string; photos: LivestockPhoto[] }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const ordered = [...photos].sort((a, b) => a.displayOrder - b.displayOrder);
  const atMax = ordered.length >= MAX_PHOTOS;

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: livestockQueryKeys.myListings });
    await queryClient.invalidateQueries({ queryKey: livestockQueryKeys.all });
  };

  const uploadFiles = async (files: File[]) => {
    if (uploading || files.length === 0) return;
    const remaining = MAX_PHOTOS - ordered.length;
    if (remaining <= 0) {
      setError('Maksimal 5 rasm.');
      return;
    }
    setError(null);
    if (files.length > remaining) {
      setError(`Faqat ${remaining} ta rasm qo‘shish mumkin (maksimal 5 ta).`);
    }
    setUploading(true);
    try {
      for (const file of files.slice(0, remaining)) {
        const problem = validateFile(file);
        if (problem) {
          setError(problem);
          continue;
        }
        try {
          await uploadLivestockPhoto(listingId, file);
        } catch (e) {
          setError(e instanceof ApiClientError ? e.message : `${file.name}: rasmni yuklashda xatolik.`);
        }
      }
      await invalidate();
    } finally {
      setUploading(false);
    }
  };

  const remove = useMutation({
    mutationFn: (photoId: string) => removeLivestockPhoto(listingId, photoId),
    onSuccess: invalidate,
    onError: (e) => setError(e instanceof ApiClientError ? e.message : 'Rasmni o‘chirishda xatolik.'),
  });
  const reorder = useMutation({
    mutationFn: (ids: string[]) => reorderLivestockPhotos(listingId, ids),
    onSuccess: invalidate,
    onError: (e) => setError(e instanceof ApiClientError ? e.message : 'Tartibni o‘zgartirishda xatolik.'),
  });
  const setPrimary = useMutation({
    mutationFn: (photoId: string) => setPrimaryLivestockPhoto(listingId, photoId),
    onSuccess: invalidate,
    onError: (e) => setError(e instanceof ApiClientError ? e.message : 'Asosiy rasmni tanlashda xatolik.'),
  });

  const move = (photoId: string, dir: -1 | 1) => {
    const ids = ordered.map((p) => p.id);
    const i = ids.indexOf(photoId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    const tmp = ids[i]!;
    ids[i] = ids[j]!;
    ids[j] = tmp;
    reorder.mutate(ids);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void uploadFiles(Array.from(event.dataTransfer.files));
  };

  const busy = uploading || reorder.isPending || setPrimary.isPending || remove.isPending;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">Rasmlar ({ordered.length}/{MAX_PHOTOS})</p>
        <p className="text-[11px] font-medium text-muted-foreground">JPEG, PNG, WebP · 5 MB gacha</p>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}

      {atMax ? (
        <p className="rounded-lg border border-line bg-subtle px-3 py-2 text-xs text-muted-foreground">Maksimal 5 rasm.</p>
      ) : (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            'rounded-xl border border-dashed transition-colors',
            dragging ? 'border-primary bg-mint' : 'border-line bg-subtle hover:border-primary/40',
          )}
        >
          <label
            className={cn(
              'flex cursor-pointer flex-col items-center justify-center gap-2 px-4 py-7 text-center',
              (uploading || busy) && 'cursor-wait opacity-70',
            )}
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-primary shadow-sm ring-1 ring-line">
              {uploading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <UploadCloud className="h-5 w-5" aria-hidden="true" />}
            </span>
            <span className="text-sm font-semibold text-ink">
              {uploading ? 'Yuklanmoqda…' : 'Rasm yuklash'}
            </span>
            <span className="text-[11.5px] text-muted-foreground">
              Rasmni bu yerga tashlang yoki tanlash uchun bosing
            </span>
            <input
              type="file"
              accept={ACCEPT}
              multiple
              disabled={uploading || busy}
              className="sr-only"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = '';
                void uploadFiles(files);
              }}
            />
          </label>
        </div>
      )}

      {ordered.length === 0 ? (
        <div className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-white px-4 py-6 text-center">
          <ImagePlus className="h-6 w-6 text-primary/40" aria-hidden="true" />
          <p className="text-xs font-medium text-muted-foreground">Hozircha rasm yo‘q. Birinchi rasm avtomatik asosiy bo‘ladi.</p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ordered.map((photo, index) => (
            <li key={photo.id} className="group overflow-hidden rounded-xl border border-line bg-white">
              <div className="relative aspect-[4/3] bg-subtle">
                <LivestockPhotoImage url={photo.url} authenticated className="h-full w-full object-cover" />
                {photo.primary ? (
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground shadow">
                    <Star className="h-3 w-3" aria-hidden="true" /> Asosiy
                  </span>
                ) : null}
                <span className="absolute right-2 top-2 rounded-full bg-ink/60 px-2 py-0.5 text-[10px] font-bold text-white">
                  {index + 1}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1 p-2">
                <Button type="button" size="sm" variant="outline" aria-label="Chapga surish" disabled={index === 0 || busy} onClick={() => move(photo.id, -1)}>
                  <ArrowLeft className="h-3.5 w-3.5" />
                </Button>
                <Button type="button" size="sm" variant="outline" aria-label="O‘ngga surish" disabled={index === ordered.length - 1 || busy} onClick={() => move(photo.id, 1)}>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={busy || photo.primary} onClick={() => setPrimary.mutate(photo.id)}>
                  <Star className="mr-1 h-3.5 w-3.5" /> {photo.primary ? 'Asosiy' : 'Asosiy qilish'}
                </Button>
                <Button type="button" size="sm" variant="outline" className="text-danger hover:text-danger" disabled={busy} onClick={() => remove.mutate(photo.id)}>
                  <Trash2 className="mr-1 h-3.5 w-3.5" /> O'chirish
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
