import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { fetchPharmacy, pharmacyQueryKeys } from '@/entities/pharmacy';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';

export function PharmacyDetailPage() {
  const { id } = useParams<{ id: string }>();

  const query = useQuery({
    queryKey: pharmacyQueryKeys.detail(id ?? ''),
    queryFn: () => fetchPharmacy(id ?? ''),
    enabled: Boolean(id),
  });

  if (query.isLoading) {
    return <p role="status" className="container py-16 text-center text-muted-foreground">Yuklanmoqda…</p>;
  }

  if (query.isError || !query.data) {
    return (
      <div className="container max-w-2xl py-16 text-center">
        <h1 className="text-2xl font-bold">Dorixona topilmadi</h1>
        <p role="alert" className="mt-2 text-muted-foreground">
          So'ralgan dorixona mavjud emas yoki hozircha ommaga ko'rinmaydi.
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/pharmacies">Katalogga qaytish</Link>
        </Button>
      </div>
    );
  }

  const p = query.data;
  const region = p.regionNameUz ?? '—';
  const district = p.districtNameUz ?? '—';
  const fullAddress = [p.regionNameUz, p.districtNameUz, p.address].filter(Boolean).join(', ');

  return (
    <div className="container mx-auto max-w-3xl px-4 py-8">
      <Button asChild variant="ghost" size="sm" className="mb-4">
        <Link to="/pharmacies">← Katalogga qaytish</Link>
      </Button>

      <Card>
        <CardContent className="space-y-4 p-6">
          <header>
            <h1 className="text-2xl font-bold">{p.name}</h1>
          </header>

          {p.description ? (
            <section>
              <h2 className="font-semibold">Tavsif</h2>
              <p className="text-sm text-muted-foreground whitespace-pre-line">{p.description}</p>
            </section>
          ) : null}

          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <Detail label="Kontakt telefon" value={p.phone} />
            <Detail label="Ish vaqti" value={p.workingHours} />
            <Detail label="Viloyat" value={region} />
            <Detail label="Tuman" value={district} />
            <Detail label="To'liq manzil" value={fullAddress || p.address} />
          </dl>

          <p className="flex flex-wrap gap-4">
            <a
              href={`tel:${p.phone}`}
              className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Bog'lanish
            </a>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-medium">{label}</dt>
      <dd className="text-muted-foreground">{value}</dd>
    </div>
  );
}
