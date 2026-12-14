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
import { PageLoader } from '@/shared/ui/loading';
import { VeterinarianCard } from '@/widgets/veterinarian-card';
import { CheckCircle2, Clock, Search, Stethoscope } from 'lucide-react';

const PAGE_SIZE = 12;

const selectClassName =
  'flex h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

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

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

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

  const isEmpty =
    !veterinariansQuery.isLoading &&
    !veterinariansQuery.isError &&
    (veterinariansQuery.data?.items.length ?? 0) === 0;

  return (
    <div className="min-h-screen bg-background">
      {/* ---------------- Hero ---------------- */}
      <section className="border-b border-line bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-16">
            <div className="space-y-6">
              <span className="inline-flex items-center rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-[11px] font-semibold text-primary uppercase tracking-tighter">
                Ishonchli professional tarmoq
              </span>
              <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
                Veterinariya mutaxassislari
              </h1>
              <p className="mt-4 max-w-lg text-lg leading-relaxed text-muted-foreground">
                Hayvonlaringiz salomatligi uchun malakali veterinariya mutaxassislarini toping.
              </p>
              <div className="mt-8 flex flex-wrap gap-4">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-primary" aria-hidden="true" />
                  <span className="text-sm font-medium text-foreground">Tasdiqlangan mutaxassislar</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-primary" aria-hidden="true" />
                  <span className="text-sm font-medium text-foreground">Tez topish</span>
                </div>
                <div className="flex items-center gap-2">
                  <Stethoscope className="h-5 w-5 text-primary" aria-hidden="true" />
                  <span className="text-sm font-medium text-foreground">Professional yordam</span>
                </div>
              </div>
            </div>
            <div className="flex justify-center lg:justify-end">
              <div className="relative h-[360px] w-full max-w-md rounded-2xl overflow-hidden shadow-[0_24px_60px_-24px_rgba(13,43,29,0.35)]">
                <img
                  src="/images/veterinarian.jpg"
                  alt="Veterinarian with a dog and cat in a clean clinic"
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-white/70 via-white/20 to-transparent" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl px-4 py-8">
        {/* ---------------- Filter panel ---------------- */}
        <section aria-label="Filtrlar" className="mb-8 rounded-2xl border border-line bg-white p-6 shadow-sm">
          <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="vet-name">Ism yoki familiya</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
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

          <div className="mt-5 flex flex-wrap items-center gap-3 pt-4 border-t border-line">
            {activeFilterCount > 0 && (
              <Button variant="outline" size="sm" onClick={resetFilters}>
                Barcha filtrlarni tozalash
              </Button>
            )}
          </div>
        </section>

        {/* ---------------- Listing header ---------------- */}
        <header className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-foreground">Veterinarlar</h2>
            {totalElements > 0 && (
              <p className="mt-1 text-sm text-muted-foreground">
                {totalElements} ta mutaxassis topildi
              </p>
            )}
          </div>
          {!veterinariansQuery.isLoading && !veterinariansQuery.isError && activeFilterCount > 0 && (
            <span className="inline-flex items-center rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-semibold text-primary">
              {activeFilterCount} faol filtr
            </span>
          )}
        </header>

        {/* ---------------- States ---------------- */}
        {veterinariansQuery.isLoading ? (
          <PageLoader label="Yuklanmoqda…" />
        ) : veterinariansQuery.isError ? (
          <div role="alert" className="rounded-2xl border border-line bg-white py-16 text-center">
            <p className="text-lg font-semibold text-foreground">Ma'lumotlarni yuklab bo'lmadi</p>
            <p className="mt-2 text-muted-foreground">
              Veterinarlar ro'yxatini olishda xatolik yuz berdi. Qayta urinib ko'ring.
            </p>
            <Button variant="outline" className="mt-6" onClick={() => veterinariansQuery.refetch()}>
              Qayta urinish
            </Button>
          </div>
        ) : isEmpty ? (
          <div className="rounded-2xl border border-line bg-white py-16 text-center">
            <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-[#edf3ef] text-primary">
              <Stethoscope className="h-10 w-10" aria-hidden="true" />
            </div>
            <h3 className="text-lg font-semibold text-foreground">Veterinarlar topilmadi</h3>
            <p className="mt-2 text-muted-foreground">
              Boshqa mutaxassislik yoki hududni tanlang, yoxud qidiruv parametrlarini o'zgartirib ko'ring.
            </p>
            {activeFilterCount > 0 && (
              <Button variant="outline" className="mt-6" onClick={resetFilters}>
                Filtrlarni tozalash
              </Button>
            )}
          </div>
        ) : (
          <>
            <div
              className={cn(
                'grid gap-6 transition-opacity duration-200',
                veterinariansQuery.isFetching && 'opacity-60',
                'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
              )}
            >
              {veterinariansQuery.data!.items.map((v, index) => (
                <div key={v.id} className="animate-stagger-in" style={{ animationDelay: `${Math.min(index * 40, 240)}ms` }}>
                  <VeterinarianCard veterinarian={v} />
                </div>
              ))}
            </div>

            <nav aria-label="Sahifalash" className="mt-8 flex items-center justify-between">
              <Button
                variant="outline"
                disabled={!veterinariansQuery.data?.hasPrevious}
                onClick={() => setPage(page - 1)}
              >
                Oldingi
              </Button>
              <span className="text-sm font-medium text-muted-foreground">
                {page + 1} / {Math.max(totalPages, 1)}
              </span>
              <Button
                variant="outline"
                disabled={!veterinariansQuery.data?.hasNext}
                onClick={() => setPage(page + 1)}
              >
                Keyingi
              </Button>
            </nav>
          </>
        )}
      </main>
    </div>
  );
}
