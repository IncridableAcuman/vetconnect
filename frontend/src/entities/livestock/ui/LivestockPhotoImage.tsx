import { useEffect, useState } from 'react';
import { ImageIcon } from 'lucide-react';
import { apiGetBlob } from '@/shared/api/apiClient';
import { cn } from '@/shared/lib/cn';
import { Skeleton } from '@/shared/ui/loading';
import { resolvePhotoUrl, toApiPath } from '../lib/photoUrl';

interface LivestockPhotoImageProps {
  url: string;
  alt?: string;
  className?: string;
  /**
   * Owner/admin contexts: photos of non-public listings require a bearer token,
   * which a plain `<img>` cannot send.
   */
  authenticated?: boolean;
}

/**
 * Renders a livestock photo with an API-origin-aware url, optional authenticated
 * loading (object URL) and a broken-image fallback. Storage keys/paths are never
 * involved - only the public photo url from the API.
 */
export function LivestockPhotoImage({ url, alt = '', className, authenticated = false }: LivestockPhotoImageProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setBlobUrl(null);
    setFailed(false);
    if (!authenticated || !url) return;

    let objectUrl: string | null = null;
    let cancelled = false;
    apiGetBlob(toApiPath(url))
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, authenticated]);

  const src = blobUrl ?? (authenticated ? null : resolvePhotoUrl(url));

  if (authenticated && url && !failed && !src) {
    return <Skeleton className={cn('rounded-none', className)} />;
  }

  if (!url || failed || !src) {
    return (
      <div
        aria-hidden="true"
        className={cn('flex items-center justify-center bg-subtle text-primary/35', className)}
      >
        <ImageIcon className="h-7 w-7" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={cn('animate-fade-in', className)}
      onError={() => setFailed(true)}
    />
  );
}
