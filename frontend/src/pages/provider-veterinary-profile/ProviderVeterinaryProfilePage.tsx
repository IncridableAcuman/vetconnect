import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { fetchMyVeterinaryProfile, veterinarianQueryKeys } from '@/entities/veterinarian';
import { VetProfileForm } from '@/features/manage-vet-profile';
import { ApiClientError } from '@/shared/api/apiClient';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { APPROVAL_STATUS_LABELS } from '@/entities/veterinarian';

export function ProviderVeterinaryProfilePage() {
  const navigate = useNavigate();

  const profileQuery = useQuery({
    queryKey: veterinarianQueryKeys.myProfile,
    queryFn: fetchMyVeterinaryProfile,
    retry: false,
  });

  const notFound =
    profileQuery.isError &&
    profileQuery.error instanceof ApiClientError &&
    profileQuery.error.status === 404;

  if (profileQuery.isLoading) {
    return <p role="status" className="container py-16 text-center text-muted-foreground">Yuklanmoqda…</p>;
  }

  if (profileQuery.isError && !notFound) {
    return (
      <div className="container max-w-2xl py-16 text-center">
        <p role="alert" className="text-destructive">Profilni yuklashda xatolik yuz berdi.</p>
        <Button variant="outline" className="mt-4" onClick={() => profileQuery.refetch()}>
          Qayta urinish
        </Button>
      </div>
    );
  }

  const existing = profileQuery.data ?? null;
  const mode = existing ? 'edit' : 'create';

  return (
    <div className="container mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">
            {mode === 'create' ? 'Veterinar profili yaratish' : 'Veterinar profilini boshqarish'}
          </h1>
          <p className="text-muted-foreground text-sm">
            Yangi profil tasdiqlanish uchun administratorga yuboriladi.
          </p>
        </div>
        {existing ? <ApprovalBadge status={existing.approvalStatus} /> : null}
      </div>

      {existing?.approvalStatus === 'REJECTED' && existing.rejectionReason ? (
        <p role="alert" className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          Rad etish sababi: {existing.rejectionReason}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Profil ma'lumotlari</CardTitle>
        </CardHeader>
        <CardContent>
          <VetProfileForm
            mode={mode}
            existing={existing}
            onSaved={() => navigate('/provider/veterinary-profile/status')}
          />
        </CardContent>
      </Card>

      <div className="mt-4">
        <Button asChild variant="ghost" size="sm">
          <Link to="/provider/veterinary-profile/status">Holatni ko'rish</Link>
        </Button>
      </div>
    </div>
  );
}

function ApprovalBadge({ status }: { status: keyof typeof APPROVAL_STATUS_LABELS }) {
  return <Badge>{APPROVAL_STATUS_LABELS[status]}</Badge>;
}
