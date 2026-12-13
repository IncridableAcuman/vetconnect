import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  APPROVAL_STATUS_LABELS,
  fetchMyVeterinaryProfile,
  resubmitMyVeterinaryProfile,
  veterinarianQueryKeys,
  type ApprovalStatus,
} from '@/entities/veterinarian';
import { ApiClientError } from '@/shared/api/apiClient';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { ButtonLoading, DetailPageSkeleton } from '@/shared/ui/loading';

const STATUS_HINTS: Record<ApprovalStatus, string> = {
  PENDING: 'Profilingiz administrator tomonidan ko\'rib chiqilmoqda.',
  APPROVED: 'Profilingiz tasdiqlandi va katalogda ko\'rinadi.',
  REJECTED: 'Profilingiz rad etildi. Sababni ko\'rib, tahrirlab qayta yuborishingiz mumkin.',
};

export function ProviderVeterinaryProfileStatusPage() {
  const queryClient = useQueryClient();

  const profileQuery = useQuery({
    queryKey: veterinarianQueryKeys.myProfile,
    queryFn: fetchMyVeterinaryProfile,
    retry: false,
  });

  const resubmitMutation = useMutation({
    mutationFn: resubmitMyVeterinaryProfile,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: veterinarianQueryKeys.myProfile });
    },
  });

  if (profileQuery.isLoading) {
    return <DetailPageSkeleton />;
  }

  const notFound =
    profileQuery.isError &&
    profileQuery.error instanceof ApiClientError &&
    profileQuery.error.status === 404;

  if (notFound) {
    return (
      <div className="container max-w-2xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">Profil topilmadi</h1>
        <p className="mt-2 text-muted-foreground">Sizda hali veterinar profili yo'q.</p>
        <Button asChild className="mt-6">
          <Link to="/provider/veterinary-profile">Profil yaratish</Link>
        </Button>
      </div>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <div className="container max-w-2xl px-4 py-16 text-center">
        <p role="alert" className="text-destructive">Holatni yuklashda xatolik yuz berdi.</p>
        <Button variant="outline" className="mt-4" onClick={() => profileQuery.refetch()}>
          Qayta urinish
        </Button>
      </div>
    );
  }

  const profile = profileQuery.data;

  return (
    <div className="container mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">Profil holati</h1>

      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold">
                {profile.firstName} {profile.lastName}
              </p>
              <p className="text-sm text-muted-foreground">{profile.professionalTitle}</p>
            </div>
            <Badge>{APPROVAL_STATUS_LABELS[profile.approvalStatus]}</Badge>
          </div>

          <p className="text-sm text-muted-foreground">{STATUS_HINTS[profile.approvalStatus]}</p>

          {profile.approvalStatus === 'REJECTED' ? (
            <div className="space-y-3">
              {profile.rejectionReason ? (
                <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                  Rad etish sababi: {profile.rejectionReason}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <Link to="/provider/veterinary-profile">Tahrirlash</Link>
                </Button>
                <Button
                  onClick={() => resubmitMutation.mutate()}
                  disabled={resubmitMutation.isPending}
                >
                  {resubmitMutation.isPending ? <ButtonLoading label="Yuborilmoqda…" /> : 'Qayta yuborish'}
                </Button>
              </div>
              {resubmitMutation.isError ? (
                <p role="alert" className="text-sm text-destructive">
                  {resubmitMutation.error instanceof ApiClientError
                    ? resubmitMutation.error.message
                    : 'Qayta yuborishda xatolik yuz berdi.'}
                </p>
              ) : null}
            </div>
          ) : (
            <Button asChild variant="outline">
              <Link to="/provider/veterinary-profile">
                {profile.approvalStatus === 'APPROVED' ? 'Tahrirlash' : 'Profilni tahrirlash'}
              </Link>
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
