import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchVeterinarians, veterinarianQueryKeys, SPECIALIZATION_OPTIONS } from '@/entities/veterinarian';
import { fetchDistricts, fetchRegions, locationQueryKeys } from '@/entities/location';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { VeterinarianCard } from '@/widgets/veterinarian-card';

const PAGE_SIZE = 12;

export function VeterinariansPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [nameInput, setNameInput] = useState(searchParams.get('name') ?? '');
  const name = useDebounce(nameInput, 300);
  const specialization = searchParams.get('specialization') ?? '';
  const regionId = searchParams.get('regionId') ?? '';
  const districtId = searchParams.get('districtId') ?? '';
  const minExperienceParam = searchParams.get('minExperience') ?? '';
  const page = Math.max(0, Number(searchParams.get('page') ?? '0') || 0);

  const filters = useMemo(
    () => ({
      name: name.trim() || undefined,
      specialization: specialization || undefined,
      regionId: regionId || undefined,
      districtId: districtId || undefined,
      minExperience: minExperienceParam === '' ? undefined : Number(minExperienceParam),
    }),
    [name, specialization, regionId, districtId, minExperienceParam],
  );

  const regionsQuery = useQuery({ queryKey: locationQueryKeys.regions, queryFn: fetchRegions });
  const districtsQuery = useQuery({
    queryKey: locationQueryKeys.districts(regionId),
    queryFn: () => fetchDistricts(regionId),
    enabled: Boolean(regionId),
  });

  const veterinariansQuery = useQuery({
    queryKey: veterinarianQueryKeys.list(filters, page, PAGE_SIZE, 'createdAt,desc'),
    queryFn: () => fetchVeterinarians(filters, page, PAGE_SIZE, 'createdAt,desc'),
  });

  const updateParam = (key: string, value: string, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (resetPage) next.delete('page');
    setSearchParams(next);
  };

  const setPage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(nextPage));
    setSearchParams(next);
  };

  const totalPages = veterinariansQuery.data?.totalPages ?? 0;

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">Veterinarlar katalogi</h1>
        <p className="text-muted-foreground">
          Tasdiqlangan veterinar mutaxassislarini qidiring va filtrlang.
        </p>
      </header>

      <section aria-label="Filtrlar" className="mb-6 grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="space-y-1.5">
          <Label htmlFor="vet-name">Ism yoki familiya</Label>
          <Input
            id="vet-name"
            value={nameInput}
            onChange={(e) => {
              setNameInput(e.target.value);
              // keep URL in sync without resetting controlled input
              const next = new URLSearchParams(searchParams);
              if (e.target.value) next.set('name', e.target.value);
              else next.delete('name');
              next.delete('page');
              setSearchParams(next, { replace: true });
            }}
            placeholder="Qidirish…"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="vet-specialization">Mutaxassislik</Label>
          <select
            id="vet-specialization"
            className={selectClassName}
            value={specialization}
            onChange={(e) => updateParam('specialization', e.target.value)}
          >
            <option value="">Barchasi</option>
            {SPECIALIZATION_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="vet-region">Viloyat</Label>
          <select
            id="vet-region"
            className={selectClassName}
            value={regionId}
            onChange={(e) => {
              const next = new URLSearchParams(searchParams);
              if (e.target.value) next.set('regionId', e.target.value);
              else next.delete('regionId');
              next.delete('districtId');
              next.delete('page');
              setSearchParams(next);
            }}
          >
            <option value="">Barchasi</option>
            {(regionsQuery.data ?? []).map((r) => (
              <option key={r.id} value={r.id}>{r.nameUz}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="vet-district">Tuman</Label>
          <select
            id="vet-district"
            className={selectClassName}
            value={districtId}
            onChange={(e) => updateParam('districtId', e.target.value)}
            disabled={!regionId}
          >
            <option value="">Barchasi</option>
            {(districtsQuery.data ?? []).map((d) => (
              <option key={d.id} value={d.id}>{d.nameUz}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="vet-min-experience">Min. tajriba (yil)</Label>
          <Input
            id="vet-min-experience"
            type="number"
            min={0}
            value={minExperienceParam}
            onChange={(e) => updateParam('minExperience', e.target.value)}
            placeholder="0"
          />
        </div>
      </section>

      {veterinariansQuery.isLoading ? (
        <p role="status" className="py-12 text-center text-muted-foreground">Yuklanmoqda…</p>
      ) : veterinariansQuery.isError ? (
        <div role="alert" className="py-12 text-center">
          <p className="text-destructive">Ma'lumotlarni yuklashda xatolik yuz berdi.</p>
          <Button variant="outline" className="mt-4" onClick={() => veterinariansQuery.refetch()}>
            Qayta urinish
          </Button>
        </div>
      ) : (veterinariansQuery.data?.items.length ?? 0) === 0 ? (
        <p className="py-12 text-center text-muted-foreground">
          Hech qanday veterinar topilmadi. Filtrlarni o'zgartirib ko'ring.
        </p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {veterinariansQuery.data!.items.map((v) => (
              <VeterinarianCard key={v.id} veterinarian={v} />
            ))}
          </div>

          <nav aria-label="Sahifalash" className="mt-6 flex items-center justify-between">
            <Button variant="outline" disabled={!veterinariansQuery.data?.hasPrevious} onClick={() => setPage(page - 1)}>
              Oldingi
            </Button>
            <span className="text-sm text-muted-foreground">
              {page + 1} / {Math.max(totalPages, 1)}
            </span>
            <Button variant="outline" disabled={!veterinariansQuery.data?.hasNext} onClick={() => setPage(page + 1)}>
              Keyingi
            </Button>
          </nav>
        </>
      )}
    </div>
  );
}

const selectClassName =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';
