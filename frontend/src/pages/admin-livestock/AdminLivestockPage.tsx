import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  fetchModerationLivestock,
  fetchModerationLivestockDetail,
  livestockQueryKeys,
  LIVESTOCK_APPROVAL_LABELS,
  type LivestockApprovalStatus,
  type LivestockModeration,
} from '@/entities/livestock';
import { LivestockModerationActions } from '@/features/livestock-moderation';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Label } from '@/shared/ui/label';

const PAGE_SIZE = 10;
type StatusFilter = LivestockApprovalStatus | 'ALL';
const selectClassName = 'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm';

export function AdminLivestockPage() {
  const [status, setStatus] = useState<StatusFilter>('PENDING');
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const listQuery = useQuery({ queryKey: livestockQueryKeys.moderation(status, page, PAGE_SIZE), queryFn: () => fetchModerationLivestock(status, page, PAGE_SIZE) });

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6"><h1 className="text-2xl font-bold">Chorva e'lonlarini moderatsiya qilish</h1><p className="text-sm text-muted-foreground">Ko'rib chiqilmagan e'lonlarni tasdiqlang yoki sabab bilan rad eting.</p></header>

      <div className="mb-4 space-y-1.5 max-w-xs">
        <Label htmlFor="status-filter">Holat</Label>
        <select id="status-filter" className={selectClassName} value={status} onChange={(e) => { setStatus(e.target.value as StatusFilter); setPage(0); setSelectedId(null); }}>
          <option value="PENDING">Kutilmoqda</option><option value="APPROVED">Tasdiqlangan</option><option value="REJECTED">Rad etilgan</option><option value="ALL">Barchasi</option>
        </select>
      </div>

      {listQuery.isLoading ? <p role="status" className="py-12 text-center text-muted-foreground">Yuklanmoqda…</p>
        : listQuery.isError ? <div role="alert" className="py-12 text-center"><p className="text-destructive">Navbatni yuklashda xatolik.</p><Button variant="outline" className="mt-4" onClick={() => listQuery.refetch()}>Qayta urinish</Button></div>
        : (listQuery.data?.items.length ?? 0) === 0 ? <p className="py-12 text-center text-muted-foreground">Ko'rib chiqiladigan e'lonlar yo'q.</p>
        : (
        <div className="grid gap-4">
          {listQuery.data!.items.map((l) => <ModerationRow key={l.id} listing={l} expanded={selectedId === l.id} onToggle={() => setSelectedId((id) => (id === l.id ? null : l.id))} />)}
          <nav aria-label="Sahifalash" className="flex items-center justify-between pt-2">
            <Button variant="outline" disabled={!listQuery.data?.hasPrevious} onClick={() => setPage((p) => p - 1)}>Oldingi</Button>
            <span className="text-sm text-muted-foreground">{page + 1} / {Math.max(listQuery.data?.totalPages ?? 1, 1)}</span>
            <Button variant="outline" disabled={!listQuery.data?.hasNext} onClick={() => setPage((p) => p + 1)}>Keyingi</Button>
          </nav>
        </div>
      )}
    </div>
  );
}

function ModerationRow({ listing, expanded, onToggle }: { listing: LivestockModeration; expanded: boolean; onToggle: () => void }) {
  const detailQuery = useQuery({ queryKey: livestockQueryKeys.moderationDetail(listing.id), queryFn: () => fetchModerationLivestockDetail(listing.id), enabled: expanded });
  const data = detailQuery.data ?? listing;
  return (
    <Card><CardContent className="space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="font-semibold">{data.title}</p><p className="text-sm text-muted-foreground">{data.price.toLocaleString('uz-UZ')} UZS · {data.quantity} dona</p></div>
        <Badge>{LIVESTOCK_APPROVAL_LABELS[data.moderationStatus]}</Badge>
      </div>
      <Button variant="outline" size="sm" onClick={onToggle}>{expanded ? 'Batafsilni yopish' : 'Batafsil'}</Button>
      {expanded ? (
        <div className="space-y-3 rounded-md border p-3 text-sm">
          {detailQuery.isLoading ? <p role="status" className="text-muted-foreground">Yuklanmoqda…</p> : (
            <dl className="grid gap-2 sm:grid-cols-2">
              <Detail label="Tavsif" value={data.description} />
              <Detail label="Chorva turi" value={data.livestockType} />
              <Detail label="Telefon" value={data.contactPhone} />
              <Detail label="Manzil" value={data.address ?? '—'} />
              <Detail label="Egasi ID" value={data.ownerUserId} />
              <Detail label="Rad etish sababi" value={data.rejectionReason ?? '—'} />
              <Detail label="Ko'rib chiqqan admin" value={data.reviewedBy ?? '—'} />
              <Detail label="Ko'rib chiqilgan vaqt" value={data.reviewedAt ?? '—'} />
              <Detail label="Egasi bloklangan" value={data.isOwnerBlocked ? 'Ha' : 'Yo\'q'} />
            </dl>
          )}
          {data.moderationStatus === 'PENDING' || data.moderationStatus === 'APPROVED' ? <LivestockModerationActions listingId={data.id} /> : null}
        </div>
      ) : null}
    </CardContent></Card>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><dt className="font-medium">{label}</dt><dd className="text-muted-foreground break-all">{value}</dd></div>;
}
