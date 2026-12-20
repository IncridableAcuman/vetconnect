import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  fetchModerationPharmacy,
  fetchModerationPharmacies,
  pharmacyQueryKeys,
  PHARMACY_APPROVAL_STATUS_LABELS,
  type PharmacyApprovalStatus,
  type PharmacyModeration,
} from '@/entities/pharmacy';
import { PharmacyModerationActions } from '@/features/pharmacy-moderation';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { TableSkeleton } from '@/shared/ui/loading';
import { Card, CardContent } from '@/shared/ui/card';
import { Label } from '@/shared/ui/label';

const PAGE_SIZE = 10;

type StatusFilter = PharmacyApprovalStatus | 'ALL';
type LifecycleFilter = 'ALL' | 'ACTIVE' | 'INACTIVE' | 'DELETED';

const selectClassName =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

export function AdminPharmaciesPage() {
  const [status, setStatus] = useState<StatusFilter>('PENDING');
  const [lifecycle, setLifecycle] = useState<LifecycleFilter>('ALL');
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const activeParam = lifecycle === 'ACTIVE' ? true : lifecycle === 'INACTIVE' ? false : undefined;
  const deletedParam = lifecycle === 'DELETED' ? true : false;

  const listQuery = useQuery({
    queryKey: pharmacyQueryKeys.moderation(status, page, PAGE_SIZE, activeParam, deletedParam),
    queryFn: () =>
      fetchModerationPharmacies(status, page, PAGE_SIZE, {
        active: activeParam,
        deleted: deletedParam,
      }),
  });

  return (
    <div className="w-full space-y-5">
      <header className="min-w-0">
        <h1 className="text-2xl font-bold">Dorixona filiallarini moderatsiya qilish</h1>
        <p className="text-sm text-muted-foreground">
          Ko'rib chiqilmagan filiallarni tasdiqlang yoki sabab bilan rad eting.
        </p>
      </header>

      <div className="mb-4 grid gap-4 sm:grid-cols-2 max-w-xl">
        <div className="space-y-1.5">
          <Label htmlFor="status-filter">Holat</Label>
          <select
            id="status-filter"
            className={selectClassName}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as StatusFilter);
              setPage(0);
              setSelectedId(null);
            }}
          >
            <option value="PENDING">Kutilmoqda</option>
            <option value="APPROVED">Tasdiqlangan</option>
            <option value="REJECTED">Rad etilgan</option>
            <option value="ALL">Barchasi</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lifecycle-filter">Faollik</Label>
          <select
            id="lifecycle-filter"
            className={selectClassName}
            value={lifecycle}
            onChange={(e) => {
              setLifecycle(e.target.value as LifecycleFilter);
              setPage(0);
              setSelectedId(null);
            }}
          >
            <option value="ALL">Barchasi (faol va nofaol)</option>
            <option value="ACTIVE">Faqat faollar</option>
            <option value="INACTIVE">Faqat nofaollar</option>
            <option value="DELETED">O‘chirilganlar</option>
          </select>
        </div>
      </div>

      {listQuery.isLoading ? (
        <TableSkeleton rows={4} />
      ) : listQuery.isError ? (
        <div role="alert" className="py-12 text-center">
          <p className="text-destructive">Navbatni yuklashda xatolik yuz berdi.</p>
          <Button variant="outline" className="mt-4" onClick={() => listQuery.refetch()}>Qayta urinish</Button>
        </div>
      ) : (listQuery.data?.items.length ?? 0) === 0 ? (
        <p className="py-12 text-center text-muted-foreground">Ko'rib chiqiladigan filiallar yo'q.</p>
      ) : (
        <div className="grid gap-4">
          {listQuery.data!.items.map((branch) => (
            <ModerationRow
              key={branch.id}
              branch={branch}
              expanded={selectedId === branch.id}
              onToggle={() => setSelectedId((id) => (id === branch.id ? null : branch.id))}
            />
          ))}

          <nav aria-label="Sahifalash" className="flex items-center justify-between pt-2">
            <Button variant="outline" disabled={!listQuery.data?.hasPrevious} onClick={() => setPage((p) => p - 1)}>
              Oldingi
            </Button>
            <span className="text-sm text-muted-foreground">
              {page + 1} / {Math.max(listQuery.data?.totalPages ?? 1, 1)}
            </span>
            <Button variant="outline" disabled={!listQuery.data?.hasNext} onClick={() => setPage((p) => p + 1)}>
              Keyingi
            </Button>
          </nav>
        </div>
      )}
    </div>
  );
}

function ModerationRow({
  branch,
  expanded,
  onToggle,
}: {
  branch: PharmacyModeration;
  expanded: boolean;
  onToggle: () => void;
}) {
  const detailQuery = useQuery({
    queryKey: pharmacyQueryKeys.moderationDetail(branch.id),
    queryFn: () => fetchModerationPharmacy(branch.id),
    enabled: expanded,
  });

  const data = detailQuery.data ?? branch;
  const location = [data.address, data.workingHours].filter(Boolean).join(' · ');

  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold">{data.name}</p>
            <p className="text-sm text-muted-foreground">{location}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge>{PHARMACY_APPROVAL_STATUS_LABELS[data.approvalStatus]}</Badge>
            <Badge
              className={
                data.deletedAt
                  ? 'border-destructive/30 bg-destructive/10 text-destructive'
                  : data.active === false
                    ? 'border-input bg-muted text-muted-foreground'
                    : undefined
              }
            >
              {data.deletedAt ? 'O‘chirilgan' : data.active === false ? 'Nofaol' : 'Faol'}
            </Badge>
          </div>
        </div>

        <Button variant="outline" size="sm" onClick={onToggle}>
          {expanded ? 'Batafsilni yopish' : 'Batafsil'}
        </Button>

        {expanded ? (
          <div className="space-y-3 rounded-md border p-3 text-sm">
            {detailQuery.isLoading ? (
              <p role="status" className="text-muted-foreground">Yuklanmoqda…</p>
            ) : (
              <dl className="grid gap-2 sm:grid-cols-2">
                <Detail label="Tavsif" value={data.description ?? '—'} />
                <Detail label="Telefon" value={data.phone} />
                <Detail label="Manzil" value={data.address} />
                <Detail label="Ish vaqti" value={data.workingHours} />
                <Detail label="Viloyat ID" value={data.regionId} />
                <Detail label="Tuman ID" value={data.districtId} />
                <Detail label="Provayder ID" value={data.providerUserId} />
                <Detail label="Rad etish sababi" value={data.rejectionReason ?? '—'} />
                <Detail label="Ko'rib chiqqan admin" value={data.reviewedBy ?? '—'} />
                <Detail label="Ko'rib chiqilgan vaqt" value={data.reviewedAt ?? '—'} />
                <Detail label="Egasi bloklangan" value={(data.isOwnerBlocked ?? data.ownerBlocked) ? 'Ha' : 'Yo\'q'} />
              </dl>
            )}

            <PharmacyModerationActions
              branchId={data.id}
              approvalStatus={data.approvalStatus}
              active={data.active}
              deletedAt={data.deletedAt}
            />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-medium">{label}</dt>
      <dd className="text-muted-foreground break-all">{value}</dd>
    </div>
  );
}
