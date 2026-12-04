import { useQuery } from '@tanstack/react-query';
import { LIVESTOCK_GENDERS, LIVESTOCK_GENDER_LABELS, LIVESTOCK_TYPES, LIVESTOCK_TYPE_LABELS, type LivestockFilters, type LivestockGender, type LivestockType } from '@/entities/livestock';
import { fetchDistricts, fetchRegions, locationQueryKeys } from '@/entities/location';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

const selectClassName = 'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

export type LivestockFiltersValue = LivestockFilters;

export function LivestockFiltersWidget({
  value,
  onChange,
}: {
  value: LivestockFiltersValue;
  onChange: (next: LivestockFiltersValue) => void;
}) {
  const regionsQuery = useQuery({ queryKey: locationQueryKeys.regions, queryFn: fetchRegions });
  const districtsQuery = useQuery({
    queryKey: locationQueryKeys.districts(value.regionId ?? ''),
    queryFn: () => fetchDistricts(value.regionId ?? ''),
    enabled: Boolean(value.regionId),
  });

  const set = (patch: Partial<LivestockFilters>) => onChange({ ...value, ...patch });

  return (
    <section aria-label="Filtrlar" className="mb-6 grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="space-y-1.5">
        <Label htmlFor="ls-name">Qidiruv</Label>
        <Input id="ls-name" value={value.name ?? ''} onChange={(e) => set({ name: e.target.value || undefined })} placeholder="Sarlavha…" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ls-type">Chorva turi</Label>
        <select id="ls-type" className={selectClassName} value={value.livestockType ?? ''} onChange={(e) => set({ livestockType: (e.target.value || undefined) as LivestockType | undefined })}>
          <option value="">Barchasi</option>
          {LIVESTOCK_TYPES.map((t) => <option key={t} value={t}>{LIVESTOCK_TYPE_LABELS[t]}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ls-gender">Jins</Label>
        <select id="ls-gender" className={selectClassName} value={value.gender ?? ''} onChange={(e) => set({ gender: (e.target.value || undefined) as LivestockGender | undefined })}>
          <option value="">Barchasi</option>
          {LIVESTOCK_GENDERS.map((g) => <option key={g} value={g}>{LIVESTOCK_GENDER_LABELS[g]}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ls-region">Viloyat</Label>
        <select id="ls-region" className={selectClassName} value={value.regionId ?? ''} onChange={(e) => set({ regionId: e.target.value || undefined, districtId: undefined })}>
          <option value="">Barchasi</option>
          {(regionsQuery.data ?? []).map((r) => <option key={r.id} value={r.id}>{r.nameUz}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ls-district">Tuman</Label>
        <select id="ls-district" className={selectClassName} value={value.districtId ?? ''} onChange={(e) => set({ districtId: e.target.value || undefined })} disabled={!value.regionId}>
          <option value="">Barchasi</option>
          {(districtsQuery.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.nameUz}</option>)}
        </select>
      </div>
    </section>
  );
}
