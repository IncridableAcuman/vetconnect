import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchLivestock, livestockQueryKeys, type LivestockFilters } from '@/entities/livestock';
import { useDebounce } from '@/shared/hooks/useDebounce';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { CardGridSkeleton } from '@/shared/ui/loading';
import { LivestockCard } from '@/widgets/livestock-card';
import { LivestockFiltersWidget } from '@/widgets/livestock-filters';

const PAGE_SIZE = 12;

export function LivestockPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [nameInput, setNameInput] = useState(searchParams.get('name') ?? '');
  const name = useDebounce(nameInput, 300);
  const page = Math.max(0, Number(searchParams.get('page') ?? '0') || 0);

  const [filters, setFilters] = useState<LivestockFilters>({
    livestockType: (searchParams.get('livestockType') as LivestockFilters['livestockType']) ?? undefined,
    gender: (searchParams.get('gender') as LivestockFilters['gender']) ?? undefined,
    regionId: searchParams.get('regionId') ?? undefined,
    districtId: searchParams.get('districtId') ?? undefined,
  });

  const queryFilters = useMemo(() => ({ ...filters, name: name.trim() || undefined }), [filters, name]);

  const query = useQuery({
    queryKey: livestockQueryKeys.list(queryFilters, page, PAGE_SIZE, 'createdAt,desc'),
    queryFn: () => fetchLivestock(queryFilters, page, PAGE_SIZE, 'createdAt,desc'),
  });

  const setPage = (next: number) => { const n = new URLSearchParams(searchParams); n.set('page', String(next)); setSearchParams(n); };
  const totalPages = query.data?.totalPages ?? 0;

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">Chorva bozori</h1>
        <p className="text-muted-foreground">Sotuvdagi chorva mollarini qidiring va filtrlang.</p>
      </header>

      <div className="mb-4 space-y-1.5">
        <input
          aria-label="Qidiruv"
          value={nameInput}
          onChange={(e) => setNameInput(e.target.value)}
          placeholder="Qidirish…"
          className="flex h-10 w-full max-w-md rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
      </div>

      <LivestockFiltersWidget
        value={{ ...filters, name: nameInput || undefined } as LivestockFilters}
        onChange={(next) => { setFilters({ livestockType: next.livestockType, gender: next.gender, regionId: next.regionId, districtId: next.districtId }); setPage(0); }}
      />

      {query.isLoading ? (
        <CardGridSkeleton withImage />
      ) : query.isError ? (
        <div role="alert" className="py-12 text-center">
          <p className="text-destructive">Ma'lumotlarni yuklashda xatolik yuz berdi.</p>
          <Button variant="outline" className="mt-4" onClick={() => query.refetch()}>Qayta urinish</Button>
        </div>
      ) : (query.data?.items.length ?? 0) === 0 ? (
        <p className="py-12 text-center text-muted-foreground">Hech qanday e'lon topilmadi. Filtrlarni o'zgartirib ko'ring.</p>
      ) : (
        <>
          <div className={cn('grid gap-4 transition-opacity duration-200 sm:grid-cols-2 lg:grid-cols-3', query.isFetching && 'opacity-70')}>
            {query.data!.items.map((l, index) => (
              <div
                key={l.id}
                style={{ animationDelay: `${Math.min(index * 45, 270)}ms` }}
                className="animate-stagger-in"
              >
                <LivestockCard listing={l} />
              </div>
            ))}
          </div>
          <nav aria-label="Sahifalash" className="mt-6 flex items-center justify-between">
            <Button variant="outline" disabled={!query.data?.hasPrevious} onClick={() => setPage(page - 1)}>Oldingi</Button>
            <span className="text-sm text-muted-foreground">{page + 1} / {Math.max(totalPages, 1)}</span>
            <Button variant="outline" disabled={!query.data?.hasNext} onClick={() => setPage(page + 1)}>Keyingi</Button>
          </nav>
        </>
      )}
    </div>
  );
}
