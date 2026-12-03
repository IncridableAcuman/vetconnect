import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/app/providers/AuthProvider';
import {
  fetchMyProviderApplications,
  providerApplicationQueryKeys,
  type ProviderApplicationStatus,
} from '@/entities/provider-application';
import { hasRole } from '@/entities/user/model';
import { ProviderApplicationForm } from '@/features/provider-application/ui/ProviderApplicationForm';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';

const STATUS_LABELS: Record<ProviderApplicationStatus, string> = {
  PENDING: 'Ko‘rib chiqilmoqda',
  APPROVED: 'Tasdiqlangan',
  REJECTED: 'Rad etilgan',
};

const STATUS_CLASSES: Record<ProviderApplicationStatus, string> = {
  PENDING: 'bg-primary/10 text-primary',
  APPROVED: 'bg-secondary text-secondary-foreground',
  REJECTED: 'bg-destructive/10 text-destructive',
};

export function ProviderApplicationPage() {
  const { user } = useAuth();
  const { data: applications = [], isLoading } = useQuery({
    queryKey: providerApplicationQueryKeys.mine,
    queryFn: fetchMyProviderApplications,
  });

  const isProvider = hasRole(user, 'PROVIDER');
  const hasPending = applications.some((application) => application.status === 'PENDING');

  return (
    <section className="container max-w-3xl py-12">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Provayder arizasi</h1>
        <p className="mt-1 text-muted-foreground">
          Veterinariya mutaxassisi yoki dorixona egasi sifatida faoliyat yuritish uchun
          ariza yuboring. Ariza administrator tomonidan ko‘rib chiqiladi.
        </p>
      </div>

      <div className="space-y-6">
        {isProvider ? (
          <Card>
            <CardHeader>
              <CardTitle>Provayder maqomi faol</CardTitle>
              <CardDescription>
                Sizning hisobingizda provayder maqomi mavjud. Profil yaratish imkoniyati
                keyingi bosqichlarda taqdim etiladi.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : hasPending ? (
          <Card>
            <CardHeader>
              <CardTitle>Ariza ko‘rib chiqilmoqda</CardTitle>
              <CardDescription>
                Ariza yuborilgan. Administrator tasdiqlagandan so‘ng provayder maqomi
                beriladi.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Yangi ariza</CardTitle>
              <CardDescription>
                Ariza izohida mutaxassisligingiz va tajribangiz haqida ma’lumot bering.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ProviderApplicationForm />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Arizalar tarixi</CardTitle>
            <CardDescription>Yuborilgan arizalar va ularning holati.</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p role="status" className="text-sm text-muted-foreground">
                Yuklanmoqda…
              </p>
            ) : applications.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Hozircha ariza yuborilmagan.
              </p>
            ) : (
              <ul className="space-y-3">
                {applications.map((application) => (
                  <li
                    key={application.id}
                    className="rounded-lg border p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium ${STATUS_CLASSES[application.status]}`}
                      >
                        {STATUS_LABELS[application.status]}
                      </span>
                      <time
                        className="text-xs text-muted-foreground"
                        dateTime={application.createdAt}
                      >
                        {new Date(application.createdAt).toLocaleDateString('uz-UZ')}
                      </time>
                    </div>
                    {application.applicationNote ? (
                      <p className="mt-2 text-sm text-muted-foreground">
                        {application.applicationNote}
                      </p>
                    ) : null}
                    {application.rejectionReason ? (
                      <p className="mt-2 rounded-md bg-destructive/5 px-3 py-2 text-sm text-destructive">
                        Sabab: {application.rejectionReason}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
