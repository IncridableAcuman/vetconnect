import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchVeterinarians, veterinarianQueryKeys, SPECIALIZATION_OPTIONS } from '@/entities/veterinarian';
import { fetchDistricts, fetchRegions, locationQueryKeys } from '@/entities/location';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { CardGridSkeleton } from '@/shared/ui/loading';
import { VeterinarianCard } from '@/widgets/veterinarian-card';
import { Search, Stethoscope } from 'lucide-react';

const PAGE_SIZE = 12;

const selectClassName =
  'flex h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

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

  const resetFilters = () => {
    setNameInput('');
    setSearchParams(new URLSearchParams());
  };

  const totalPages = veterinariansQuery.data?.totalPages ?? 0;
  const totalElements = veterinariansQuery.data?.totalElements ?? 0;

  return (
    <div className="min-h-screen bg-[#F6F8F7]">
      <section className="border-b border-[#E4EAE6] bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 py-12 md:grid-cols-2 md:py-16">
          <div className="animate-fade-up">
            <p className="mb-3 text-xs font-semibold tracking-[0.2em] text-[#16845B]">
              VETERINARY PROFESSIONAL NETWORK
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[#172923] md:text-4xl">
              Veterinariya mutaxassislari
            </h1>
            <p className="mt-4 max-w-xl text-base text-[#718078]">
              Hayvonlar salomatligi uchun ishonchli va malakali veterinariya mutaxassislarini toping.
            </p>
          </div>
          <div className="flex justify-center md:justify-end">
            <div className="animate-scale-in relative flex h-44 w-44 items-center justify-center rounded-3xl bg-[#EAF5EF]">
              <Stethoscope className="h-20 w-20 text-[#16845B]" aria-hidden="true" />
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl px-4 py-8">
        <section aria-label="Filtrlar" className="mb-8 rounded-2xl border border-[#E4EAE6] bg-white p-5 shadow-sm">
          <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="vet-name">Ism yoki familiya</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#718078]" aria-hidden="true" />
                <Input
                  id="vet-name"
                  className="pl-9"
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    const next = new URLSearchParams(searchParams);
                    if (e.target.value) next.set('name', e.target.value);
                    else next.delete('name');
                    next.delete('page');
                    setSearchParams(next, { replace: true });
                  }}
                  placeholder="Veterinar ismini kiriting..."
                />
              </div>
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
              <Label htmlFor="vet-min-exp">Min. tajriba (yil)</Label>
              <Input
                id="vet-min-exp"
                type="number"
                min={0}
                value={minExperienceParam}
                onChange={(e) => updateParam('minExperience', e.target.value)}
                placeholder="0"
              />
            </div>
          </div>
        </section>

        <header className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-[#172923]">Veterinarlar</h2>
            <p className="text-sm text-[#718078]">O'zbekiston bo'ylab tasdiqlangan veterinariya mutaxassislari.</p>
          </div>
          {!veterinariansQuery.isLoading && !veterinariansQuery.isError && (
            <span className="rounded-full bg-[#EAF5EF] px-3 py-1 text-sm font-medium text-[#0B3D2E]">
              {totalElements} ta mutaxassis
            </span>
          )}
        </header>

        {veterinariansQuery.isLoading ? (
          <CardGridSkeleton />
        ) : veterinariansQuery.isError ? (
          <div role="alert" className="rounded-2xl border border-[#E4EAE6] bg-white py-12 text-center">
            <p className="text-lg font-semibold text-[#172923]">Ma'lumotlarni yuklab bo'lmadi</p>
            <p className="mt-2 text-[#718078]">Veterinarlar ro'yxatini olishda xatolik yuz berdi. Qayta urinib ko'ring.</p>
            <Button variant="outline" className="mt-4" onClick={() => veterinariansQuery.refetch()}>
              Qayta urinish
            </Button>
          </div>
        ) : (veterinariansQuery.data?.items.length ?? 0) === 0 ? (
          <div className="rounded-2xl border border-[#E4EAE6] bg-white py-12 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#EAF5EF]">
              <Stethoscope className="h-8 w-8 text-[#16845B]" aria-hidden="true" />
            </div>
            <p className="text-lg font-semibold text-[#172923]">Veterinarlar topilmadi</p>
            <p className="mt-2 text-[#718078]">Boshqa mutaxassislik yoki hududni tanlang, yoxud qidiruv parametrlarini o'zgartirib ko'ring.</p>
            <Button variant="outline" className="mt-4" onClick={resetFilters}>
              Filtrlarni tozalash
            </Button>
          </div>
        ) : (
          <>
            <div className={cn('grid gap-4 transition-opacity duration-200 sm:grid-cols-2 lg:grid-cols-3', veterinariansQuery.isFetching && 'opacity-70')}>
              {veterinariansQuery.data!.items.map((v, index) => (
                <div
                  key={v.id}
                  style={{ animationDelay: `${Math.min(index * 45, 270)}ms` }}
                  className="animate-stagger-in"
                >
                  <VeterinarianCard veterinarian={v} />
                </div>
              ))}
            </div>

            <nav aria-label="Sahifalash" className="mt-6 flex items-center justify-between">
              <Button variant="outline" disabled={!veterinariansQuery.data?.hasPrevious} onClick={() => setPage(page - 1)}>
                Oldingi
              </Button>
              <span className="text-sm text-[#718078]">
                {page + 1} / {Math.max(totalPages, 1)}
              </span>
              <Button variant="outline" disabled={!veterinariansQuery.data?.hasNext} onClick={() => setPage(page + 1)}>
                Keyingi
              </Button>
            </nav>
          </>
        )}
      </main>
    </div>
  );
}
