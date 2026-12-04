import { useQuery } from '@tanstack/react-query';
import { Pill } from 'lucide-react';
import { Link } from 'react-router-dom';
import { fetchModerationPharmacies, fetchMyPharmacyBranches, pharmacyQueryKeys } from '@/entities/pharmacy';

const sectionClass =
  'rounded-2xl border border-[#d9ebe0] bg-[#eff8f1] p-4';
const linkClass =
  'inline-flex h-8 items-center justify-center rounded-full bg-primary px-4 text-[11.5px] font-semibold text-white transition-colors hover:bg-primary/90';
const linkOutlineClass =
  'inline-flex h-8 items-center justify-center rounded-full border border-[#d9ebe0] bg-white px-4 text-[11.5px] font-semibold text-primary transition-colors hover:bg-mint';

/** PROVIDER dashboard widget: owned branch counts + shortcuts (real API data). */
export function ProviderPharmacyDashboard() {
  const branchesQuery = useQuery({
    queryKey: pharmacyQueryKeys.myBranches,
    queryFn: fetchMyPharmacyBranches,
    retry: false,
  });

  const branches = branchesQuery.data?.items ?? [];
  const total = branchesQuery.data?.totalElements ?? branches.length;
  const pendingCount = branches.filter((b) => b.approvalStatus === 'PENDING').length;
  const rejectedCount = branches.filter((b) => b.approvalStatus === 'REJECTED').length;
  const rejected = branches.filter((b) => b.approvalStatus === 'REJECTED');

  return (
    <section className={sectionClass} aria-label="Dorixona filiallari">
      <p className="flex items-center gap-2 text-[12.5px] font-bold text-ink">
        <Pill className="h-4 w-4 text-primary" aria-hidden="true" />
        Dorixona filiallari
      </p>

      {branchesQuery.isLoading ? (
        <p className="mt-2 text-[11px] text-muted-foreground">Yuklanmoqda…</p>
      ) : branchesQuery.isError ? (
        <p role="alert" className="mt-1.5 text-[11px] text-destructive">
          Filiallarni yuklashda xatolik yuz berdi.
        </p>
      ) : (
        <>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <MiniStat label="Jami" value={total} />
            <MiniStat label="Kutilmoqda" value={pendingCount} />
            <MiniStat label="Rad etilgan" value={rejectedCount} />
          </div>

          {rejectedCount > 0 ? (
            <div className="mt-2 space-y-1">
              {rejected.slice(0, 3).map((branch) => (
                <p key={branch.id} className="text-[11px] leading-relaxed text-destructive">
                  Rad etilgan filial: {branch.name}
                  {branch.rejectionReason ? ` — ${branch.rejectionReason}` : ''}
                </p>
              ))}
            </div>
          ) : null}
        </>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <Link to="/provider/pharmacies" className={linkClass}>
          Boshqarish
        </Link>
        <Link to="/provider/pharmacies" className={linkOutlineClass}>
          Filial yaratish
        </Link>
      </div>
    </section>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-[#d9ebe0] bg-white px-2 py-1.5">
      <p className="text-[13px] font-extrabold text-ink">{value}</p>
      <p className="text-[10px] text-muted-foreground">{label}</p>
    </div>
  );
}

/** USER dashboard widget: link to browse pharmacies. */
export function UserPharmaciesLink() {
  return (
    <section className={sectionClass} aria-label="Dorixonalar">
      <p className="flex items-center gap-2 text-[12.5px] font-bold text-ink">
        <Pill className="h-4 w-4 text-primary" aria-hidden="true" />
        Dorixonalar
      </p>
      <p className="mt-1.5 text-[11px] leading-relaxed text-[#4c5a51]">
        Tasdiqlangan veterinariya dorixonalarini ko'ring va bog'laning.
      </p>
      <div className="mt-3">
        <Link to="/pharmacies" className={linkClass}>
          Dorixonalarni ko'rish
        </Link>
      </div>
    </section>
  );
}

/** ADMIN dashboard widget: pending pharmacy moderation count + link. */
export function AdminPharmacyModeration() {
  const pendingQuery = useQuery({
    queryKey: pharmacyQueryKeys.moderation('PENDING', 0, 1),
    queryFn: () => fetchModerationPharmacies('PENDING', 0, 1),
    retry: false,
  });

  return (
    <section className={sectionClass} aria-label="Dorixona moderatsiyasi">
      <p className="flex items-center gap-2 text-[12.5px] font-bold text-ink">
        <Pill className="h-4 w-4 text-primary" aria-hidden="true" />
        Dorixona moderatsiyasi
      </p>
      <p className="mt-1.5 text-[11px] leading-relaxed text-[#4c5a51]">
        {pendingQuery.isLoading
          ? 'Yuklanmoqda…'
          : `Ko'rib chiqilmagan filiallar: ${pendingQuery.data?.totalElements ?? 0}`}
      </p>
      <div className="mt-3">
        <Link to="/admin/pharmacies" className={linkClass}>
          Moderatsiya navbati
        </Link>
      </div>
    </section>
  );
}
