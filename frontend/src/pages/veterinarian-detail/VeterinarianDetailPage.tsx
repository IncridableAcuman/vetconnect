import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { fetchVeterinarian, veterinarianQueryKeys } from '@/entities/veterinarian';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';

export function VeterinarianDetailPage() {
  const { id } = useParams<{ id: string }>();

  const query = useQuery({
    queryKey: veterinarianQueryKeys.detail(id ?? ''),
    queryFn: () => fetchVeterinarian(id ?? ''),
    enabled: Boolean(id),
  });

  if (query.isLoading) {
    return <p role="status" className="container py-16 text-center text-muted-foreground">Yuklanmoqda…</p>;
  }

  if (query.isError || !query.data) {
    return (
      <div className="container max-w-2xl py-16 text-center">
        <h1 className="text-2xl font-bold">Veterinar topilmadi</h1>
        <p role="alert" className="mt-2 text-muted-foreground">
          So'ralgan profil mavjud emas yoki hozircha ommaga ko'rinmaydi.
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/veterinarians">Katalogga qaytish</Link>
        </Button>
      </div>
    );
  }

  const v = query.data;
  const fullName = `${v.firstName} ${v.lastName}`.trim();
  const location = [v.regionNameUz, v.districtNameUz, v.address].filter(Boolean).join(', ');

  return (
    <div className="container mx-auto max-w-3xl px-4 py-8">
      <Button asChild variant="ghost" size="sm" className="mb-4">
        <Link to="/veterinarians">← Katalogga qaytish</Link>
      </Button>

      <Card>
        <CardContent className="space-y-4 p-6">
          <header>
            <h1 className="text-2xl font-bold">{fullName}</h1>
            <p className="text-muted-foreground">{v.professionalTitle}</p>
          </header>

          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <Detail label="Mutaxassislik" value={v.specialization} />
            <Detail label="Tajriba" value={`${v.experienceYears} yil`} />
            <Detail label="Joylashuv" value={location || '—'} />
            <Detail label="Kontakt telefon" value={v.phone} />
          </dl>

          {v.education ? (
            <section>
              <h2 className="font-semibold">Ta'lim</h2>
              <p className="text-sm text-muted-foreground whitespace-pre-line">{v.education}</p>
            </section>
          ) : null}

          {v.description ? (
            <section>
              <h2 className="font-semibold">Tavsif</h2>
              <p className="text-sm text-muted-foreground whitespace-pre-line">{v.description}</p>
            </section>
          ) : null}

          <p>
            <a href={`tel:${v.phone}`} className="text-primary hover:underline">
              {v.phone}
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
