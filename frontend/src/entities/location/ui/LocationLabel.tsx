import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { fetchDistricts, fetchRegions, locationQueryKeys } from '../api';

/**
 * Human-readable region/district for an entity that only carries scalar ids.
 * Names come from the cached location endpoints (one districts query per
 * region, shared across cards).
 */
export function LocationLabel({
  regionId,
  districtId,
  address,
  className,
}: {
  regionId: string;
  districtId: string;
  address?: string | null;
  className?: string;
}) {
  const regionsQuery = useQuery({ queryKey: locationQueryKeys.regions, queryFn: fetchRegions });
  const districtsQuery = useQuery({
    queryKey: locationQueryKeys.districts(regionId),
    queryFn: () => fetchDistricts(regionId),
    enabled: Boolean(regionId),
  });

  const region = regionsQuery.data?.find((item) => item.id === regionId)?.nameUz;
  const district = districtsQuery.data?.find((item) => item.id === districtId)?.nameUz;
  const parts = [region, district].filter(Boolean);

  if (parts.length === 0 && !address) {
    return null;
  }

  return (
    <p className={cn('flex items-start gap-1 text-[12px] text-muted-foreground', className)}>
      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">
        {parts.join(', ')}
        {address ? `${parts.length ? ' · ' : ''}${address}` : ''}
      </span>
    </p>
  );
}
