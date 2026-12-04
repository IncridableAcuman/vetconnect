import { useQuery } from '@tanstack/react-query';
import { HeartPulse } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  APPROVAL_STATUS_LABELS,
  fetchModerationVeterinarians,
  fetchMyVeterinaryProfile,
  veterinarianQueryKeys,
} from '@/entities/veterinarian';
import { ApiClientError } from '@/shared/api/apiClient';
import { Badge } from '@/shared/ui/badge';

const sectionClass =
  'rounded-2xl border border-[#d9ebe0] bg-[#eff8f1] p-4';
const linkClass =
  'inline-flex h-8 items-center justify-center rounded-full bg-primary px-4 text-[11.5px] font-semibold text-white transition-colors hover:bg-primary/90';
const linkOutlineClass =
  'inline-flex h-8 items-center justify-center rounded-full border border-[#d9ebe0] bg-white px-4 text-[11.5px] font-semibold text-primary transition-colors hover:bg-mint';

/** PROVIDER dashboard widget: veterinary profile status + actions. */
export function ProviderVeterinaryDashboard() {
  const profileQuery = useQuery({
    queryKey: veterinarianQueryKeys.myProfile,
    queryFn: fetchMyVeterinaryProfile,
    retry: false,
  });

  const notFound =
    profileQuery.isError &&
    profileQuery.error instanceof ApiClientError &&
    profileQuery.error.status === 404;

  return (
    <section className={sectionClass} aria-label="Veterinar profili">
      <p className="flex items-center gap-2 text-[12.5px] font-bold text-ink">
        <HeartPulse className="h-4 w-4 text-primary" aria-hidden="true" />
        Veterinar profili
      </p>

      {profileQuery.isLoading ? (
        <p className="mt-2 text-[11px] text-muted-foreground">Yuklanmoqda…</p>
      ) : notFound ? (
        <>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#4c5a51]">
            Veterinar profilingiz hali yaratilmagan.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/provider/veterinary-profile" className={linkClass}>
              Profil yaratish
            </Link>
          </div>
        </>
      ) : profileQuery.isError ? (
        <p role="alert" className="mt-1.5 text-[11px] text-destructive">
          Profilni yuklashda xatolik yuz berdi.
        </p>
      ) : profileQuery.data ? (
        <>
          <div className="mt-2 flex items-center gap-2">
            <Badge>{APPROVAL_STATUS_LABELS[profileQuery.data.approvalStatus]}</Badge>
            <span className="text-[11px] text-muted-foreground">
              {profileQuery.data.firstName} {profileQuery.data.lastName}
            </span>
          </div>
          {profileQuery.data.approvalStatus === 'REJECTED' && profileQuery.data.rejectionReason ? (
            <p className="mt-1.5 text-[11px] leading-relaxed text-destructive">
              Sabab: {profileQuery.data.rejectionReason}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/provider/veterinary-profile" className={linkClass}>
              Tahrirlash
            </Link>
            <Link to="/provider/veterinary-profile/status" className={linkOutlineClass}>
              Holatni ko'rish
            </Link>
          </div>
        </>
      ) : null}
    </section>
  );
}

/** USER dashboard widget: link to browse veterinarians. */
export function UserVeterinariansLink() {
  return (
    <section className={sectionClass} aria-label="Veterinarlar">
      <p className="flex items-center gap-2 text-[12.5px] font-bold text-ink">
        <HeartPulse className="h-4 w-4 text-primary" aria-hidden="true" />
        Veterinarlar
      </p>
      <p className="mt-1.5 text-[11px] leading-relaxed text-[#4c5a51]">
        Tasdiqlangan veterinar mutaxassislarini ko'ring va bog'laning.
      </p>
      <div className="mt-3">
        <Link to="/veterinarians" className={linkClass}>
          Veterinarlarni ko'rish
        </Link>
      </div>
    </section>
  );
}

/** ADMIN dashboard widget: pending veterinary moderation count + link. */
export function AdminVeterinaryModeration() {
  const pendingQuery = useQuery({
    queryKey: veterinarianQueryKeys.moderation('PENDING', 0, 1),
    queryFn: () => fetchModerationVeterinarians('PENDING', 0, 1),
    retry: false,
  });

  return (
    <section className={sectionClass} aria-label="Veterinar moderatsiyasi">
      <p className="flex items-center gap-2 text-[12.5px] font-bold text-ink">
        <HeartPulse className="h-4 w-4 text-primary" aria-hidden="true" />
        Veterinar moderatsiyasi
      </p>
      <p className="mt-1.5 text-[11px] leading-relaxed text-[#4c5a51]">
        {pendingQuery.isLoading
          ? 'Yuklanmoqda…'
          : `Ko'rib chiqilmagan profillar: ${pendingQuery.data?.totalElements ?? 0}`}
      </p>
      <div className="mt-3">
        <Link to="/admin/veterinarians" className={linkClass}>
          Moderatsiya navbati
        </Link>
      </div>
    </section>
  );
}
