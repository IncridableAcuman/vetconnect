import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CheckCircle2, ChevronRight, Plus, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  fetchMyLivestock,
  livestockQueryKeys,
  LIVESTOCK_APPROVAL_LABELS,
  LIVESTOCK_STATUS_LABELS,
  resubmitLivestock,
  updateLivestockStatus,
  type LivestockListingStatus,
  type LivestockOwner,
  LIVESTOCK_LISTING_STATUSES,
} from '@/entities/livestock';
import { LivestockCreateWorkspace, LivestockForm, LivestockPhotoManager } from '@/features/manage-livestock';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';

export function MyLivestockPage() {
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const listingsQuery = useQuery({ queryKey: livestockQueryKeys.myListings, queryFn: fetchMyLivestock });
  const listings = listingsQuery.data?.items ?? [];

  const invalidate = async () => { await queryClient.invalidateQueries({ queryKey: livestockQueryKeys.all }); };

  const resubmit = useMutation({ mutationFn: (id: string) => resubmitLivestock(id), onSuccess: invalidate });
  const setStatus = useMutation({ mutationFn: ({ id, status }: { id: string; status: LivestockListingStatus }) => updateLivestockStatus(id, status), onSuccess: invalidate });

  if (creating) {
    return (
      <LivestockCreateWorkspace
        onCancel={() => setCreating(false)}
        onCreated={(listing) => {
          setCreating(false);
          setEditingId(null);
          setNotice(`“${listing.title}” e’loni yaratildi va moderatsiyaga yuborildi.`);
        }}
      />
    );
  }

  return (
    <div className="w-full space-y-5">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
        <Link to="/profile" className="transition-colors hover:text-primary">Bosh panel</Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="font-semibold text-ink">Mening e’lonlarim</span>
      </nav>

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">Mening e'lonlarim</h1>
          <p className="mt-1 text-sm text-muted-foreground">Chorva e’lonlarini boshqaring, tahrirlang va rasmlarini yangilang.</p>
        </div>
        <Button onClick={() => { setCreating(true); setEditingId(null); setNotice(null); }} className="h-10 rounded-xl">
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Yangi e’lon
        </Button>
      </header>

      {notice ? (
        <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-success/20 bg-success-soft px-4 py-3 text-sm font-medium text-ink">
          <span className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            {notice}
          </span>
          <button type="button" aria-label="Yopish" onClick={() => setNotice(null)} className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-white/60 hover:text-ink">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {listingsQuery.isLoading ? (
        <p role="status" className="py-12 text-center text-muted-foreground">Yuklanmoqda…</p>
      ) : listingsQuery.isError ? (
        <div role="alert" className="py-12 text-center"><p className="text-destructive">Yuklashda xatolik.</p><Button variant="outline" className="mt-4" onClick={() => listingsQuery.refetch()}>Qayta urinish</Button></div>
      ) : listings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center">
          <p className="text-sm font-semibold text-ink">Hozircha e'lonlar yo'q.</p>
          <p className="mt-1 text-xs text-muted-foreground">Birinchi chorva e'loningizni yaratish uchun “Yangi e'lon” tugmasini bosing.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {listings.map((l) => (
            <ListingCard key={l.id} listing={l} editing={editingId === l.id}
              onToggleEdit={() => setEditingId((id) => (id === l.id ? null : l.id))}
              onResubmit={() => resubmit.mutate(l.id)}
              onStatus={(s) => setStatus.mutate({ id: l.id, status: s })}
              onCancelEdit={() => setEditingId(null)} />
          ))}
        </div>
      )}
    </div>
  );
}

function ListingCard({ listing, editing, onToggleEdit, onResubmit, onStatus, onCancelEdit }: {
  listing: LivestockOwner; editing: boolean; onToggleEdit: () => void; onResubmit: () => void; onStatus: (s: LivestockListingStatus) => void; onCancelEdit: () => void;
}) {
  return (
    <Card className="rounded-2xl border-line"><CardContent className="space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="font-semibold">{listing.title}</p><p className="text-sm text-muted-foreground">{listing.price.toLocaleString('uz-UZ')} UZS · {listing.quantity} dona</p></div>
        <div className="flex gap-2"><Badge>{LIVESTOCK_APPROVAL_LABELS[listing.moderationStatus]}</Badge><Badge>{LIVESTOCK_STATUS_LABELS[listing.listingStatus]}</Badge></div>
      </div>

      {listing.moderationStatus === 'REJECTED' && listing.rejectionReason ? (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">Rad etish sababi: {listing.rejectionReason}</p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={onToggleEdit}>{editing ? 'Tahrirni yopish' : 'Tahrirlash'}</Button>
        {listing.moderationStatus === 'REJECTED' ? <Button size="sm" onClick={onResubmit}>Qayta yuborish</Button> : null}
        <select className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={listing.listingStatus} onChange={(e) => onStatus(e.target.value as LivestockListingStatus)}>
          {LIVESTOCK_LISTING_STATUSES.map((s) => <option key={s} value={s}>{LIVESTOCK_STATUS_LABELS[s]}</option>)}
        </select>
      </div>

      {editing ? (
        <div className="space-y-4 rounded-xl border border-line p-4">
          <LivestockForm mode="edit" existing={listing} onSaved={onCancelEdit} onCancel={onCancelEdit} />
          <LivestockPhotoManager listingId={listing.id} photos={listing.photos} />
        </div>
      ) : null}
    </CardContent></Card>
  );
}
