import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchPharmacies, pharmacyQueryKeys } from '@/entities/pharmacy';
import { fetchDistricts, fetchRegions, locationQueryKeys } from '@/entities/location';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { CardGridSkeleton } from '@/shared/ui/loading';
import { PharmacyCard } from '@/widgets/pharmacy-card';
import { Search, Building2 } from 'lucide-react';

const PAGE_SIZE = 12;

const selectClassName =
  'flex h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

export function PharmaciesPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [nameInput, setNameInput] = useState(searchParams.get('name') ?? '');
  const name = useDebounce(nameInput, 300);
  const regionId = searchParams.get('regionId') ?? '';
  const districtId = searchParams.get('districtId') ?? '';
  const page = Math.max(0, Number(searchParams.get('page') ?? '0') || 0);

  const filters = useMemo(
    () => ({
      name: name.trim() || undefined,
      regionId: regionId || undefined,
      districtId: districtId || undefined,
    }),
    [name, regionId, districtId],
  );

  const regionsQuery = useQuery({ queryKey: locationQueryKeys.regions, queryFn: fetchRegions });
  const districtsQuery = useQuery({
    queryKey: locationQueryKeys.districts(regionId),
    queryFn: () => fetchDistricts(regionId),
    enabled: Boolean(regionId),
  });

  const pharmaciesQuery = useQuery({
    queryKey: pharmacyQueryKeys.list(filters, page, PAGE_SIZE, 'createdAt,desc'),
    queryFn: () => fetchPharmacies(filters, page, PAGE_SIZE, 'createdAt,desc'),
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

  const totalPages = pharmaciesQuery.data?.totalPages ?? 0;
  const totalElements = pharmaciesQuery.data?.totalElements ?? 0;

  return (
    <div className="min-h-screen bg-[#F6F8F7]">
      <section className="border-b border-[#E4EAE6] bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 py-12 md:grid-cols-2 md:py-16">
          <div className="animate-fade-up">
            <p className="mb-3 text-xs font-semibold tracking-[0.2em] text-[#16845B]">
              VETERINARY PHARMACY NETWORK
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[#172923] md:text-4xl">
              Veterinariya dorixonalari
            </h1>
            <p className="mt-4 max-w-xl text-base text-[#718078]">
              Hayvonlar salomatligi uchun kerakli veterinariya dori vositalari va mahsulotlarini toping.
            </p>
          </div>
          <div className="flex justify-center md:justify-end">
            <div className="animate-scale-in relative flex h-44 w-44 items-center justify-center rounded-3xl bg-[#EAF5EF]">
              <Building2 className="h-20 w-20 text-[#16845B]" aria-hidden="true" />
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl px-4 py-8">
        <section aria-label="Filtrlar" className="mb-8 rounded-2xl border border-[#E4EAE6] bg-white p-5 shadow-sm">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="pharmacy-name">Dorixona nomi</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#718078]" aria-hidden="true" />
                <Input
                  id="pharmacy-name"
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
                  placeholder="Dorixona nomi yoki manzilini kiriting..."
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pharmacy-region">Viloyat</Label>
              <select
                id="pharmacy-region"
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
              <Label htmlFor="pharmacy-district">Tuman</Label>
              <select
                id="pharmacy-district"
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
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => {}} className="bg-[#16845B] hover:bg-[#0B3D2E]">
              Qidirish
            </Button>
            <Button variant="outline" onClick={resetFilters}>
              Filtrlarni tozalash
            </Button>
          </div>
        </section>

        <header className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-[#172923]">Dorixonalar</h2>
            <p className="text-sm text-[#718078]">O'zbekiston bo'ylab veterinariya dorixonalarini toping.</p>
          </div>
          {!pharmaciesQuery.isLoading && !pharmaciesQuery.isError && (
            <span className="rounded-full bg-[#EAF5EF] px-3 py-1 text-sm font-medium text-[#0B3D2E]">
              {totalElements} ta dorixona
            </span>
          )}
        </header>

        {pharmaciesQuery.isLoading ? (
          <CardGridSkeleton />
        ) : pharmaciesQuery.isError ? (
          <div role="alert" className="rounded-2xl border border-[#E4EAE6] bg-white py-12 text-center">
            <p className="text-lg font-semibold text-[#172923]">Ma'lumotlarni yuklab bo'lmadi</p>
            <p className="mt-2 text-[#718078]">Dorixonalar ro'yxatini olishda xatolik yuz berdi. Qayta urinib ko'ring.</p>
            <Button variant="outline" className="mt-4" onClick={() => pharmaciesQuery.refetch()}>
              Qayta urinish
            </Button>
          </div>
        ) : (pharmaciesQuery.data?.items.length ?? 0) === 0 ? (
          <div className="rounded-2xl border border-[#E4EAE6] bg-white py-12 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#EAF5EF]">
              <Building2 className="h-8 w-8 text-[#16845B]" aria-hidden="true" />
            </div>
            <p className="text-lg font-semibold text-[#172923]">Hozircha dorixonalar topilmadi</p>
            <p className="mt-2 text-[#718078]">Boshqa hududni tanlang yoki qidiruv parametrlarini o'zgartirib ko'ring.</p>
            <Button variant="outline" className="mt-4" onClick={resetFilters}>
              Filtrlarni tozalash
            </Button>
          </div>
        ) : (
          <>
            <div className={cn('grid gap-4 transition-opacity duration-200 sm:grid-cols-2 lg:grid-cols-3', pharmaciesQuery.isFetching && 'opacity-70')}>
              {pharmaciesQuery.data!.items.map((p, index) => (
                <div
                  key={p.id}
                  style={{ animationDelay: `${Math.min(index * 45, 270)}ms` }}
                  className="animate-stagger-in"
                >
                  <PharmacyCard pharmacy={p} />
                </div>
              ))}
            </div>

            <nav aria-label="Sahifalash" className="mt-6 flex items-center justify-between">
              <Button variant="outline" disabled={!pharmaciesQuery.data?.hasPrevious} onClick={() => setPage(page - 1)}>
                Oldingi
              </Button>
              <span className="text-sm text-[#718078]">
                {page + 1} / {Math.max(totalPages, 1)}
              </span>
              <Button variant="outline" disabled={!pharmaciesQuery.data?.hasNext} onClick={() => setPage(page + 1)}>
                Keyingi
              </Button>
            </nav>
          </>
        )}
      </main>
    </div>
  );
}
