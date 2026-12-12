import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { fetchLivestockDetail, livestockQueryKeys, LIVESTOCK_GENDER_LABELS, LIVESTOCK_TYPE_LABELS, resolvePhotoUrl } from '@/entities/livestock';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';

export function LivestockDetailPage() {
  const { id } = useParams<{ id: string }>();
  const query = useQuery({ queryKey: livestockQueryKeys.detail(id ?? ''), queryFn: () => fetchLivestockDetail(id ?? ''), enabled: Boolean(id) });

  if (query.isLoading) return <p role="status" className="container py-16 text-center text-muted-foreground">Yuklanmoqda…</p>;
  if (query.isError || !query.data) {
    return (
      <div className="container max-w-2xl py-16 text-center">
        <h1 className="text-2xl font-bold">E'lon topilmadi</h1>
        <p role="alert" className="mt-2 text-muted-foreground">So'ralgan e'lon mavjud emas yoki hozircha ommaga ko'rinmaydi.</p>
        <Button asChild variant="outline" className="mt-6"><Link to="/livestock">Bozorga qaytish</Link></Button>
      </div>
    );
  }

  const l = query.data;
  const location = [l.regionNameUz, l.districtNameUz, l.address].filter(Boolean).join(', ');
  const photos = [...l.photos].sort((a, b) => a.displayOrder - b.displayOrder);

  return (
    <div className="container mx-auto max-w-3xl px-4 py-8">
      <Button asChild variant="ghost" size="sm" className="mb-4"><Link to="/livestock">← Bozorga qaytish</Link></Button>
      <Card><CardContent className="space-y-4 p-6">
        {photos.length ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {photos.map((p) => <img key={p.id} src={resolvePhotoUrl(p.url)} alt={l.title} className="h-48 w-full rounded-lg object-cover" />)}
          </div>
        ) : null}
        <header><h1 className="text-2xl font-bold break-words">{l.title}</h1></header>
        <p className="text-lg font-medium">{l.price.toLocaleString('uz-UZ')} UZS{l.quantity > 1 ? ` · ${l.quantity} dona` : ''}</p>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <Detail label="Chorva turi" value={LIVESTOCK_TYPE_LABELS[l.livestockType]} />
          <Detail label="Jins" value={LIVESTOCK_GENDER_LABELS[l.gender]} />
          <Detail label="Turkum" value={l.breed ?? '—'} />
          <Detail label="Yosh" value={l.ageInMonths != null ? `${l.ageInMonths} oy` : '—'} />
          <Detail label="Vazn" value={l.weightKg != null ? `${l.weightKg} kg` : '—'} />
          <Detail label="Joylashuv" value={location || '—'} />
          <Detail label="Kontakt telefon" value={l.contactPhone} />
        </dl>
        <section><h2 className="font-semibold">Tavsif</h2><p className="text-sm text-muted-foreground whitespace-pre-line">{l.description}</p></section>
        <a href={`tel:${l.contactPhone}`} className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">Bog'lanish</a>
      </CardContent></Card>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><dt className="font-medium">{label}</dt><dd className="text-muted-foreground">{value}</dd></div>;
}
