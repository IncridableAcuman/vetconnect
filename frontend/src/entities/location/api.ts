import { apiGet } from '@/shared/api/apiClient';
import type { District, Region } from './model';

export const locationQueryKeys = {
  regions: ['locations', 'regions'] as const,
  districts: (regionId: string) => ['locations', 'districts', regionId] as const,
};

export function fetchRegions(): Promise<Region[]> {
  return apiGet<Region[]>('/locations/regions');
}

export function fetchDistricts(regionId: string): Promise<District[]> {
  return apiGet<District[]>(`/locations/regions/${regionId}/districts`);
}
