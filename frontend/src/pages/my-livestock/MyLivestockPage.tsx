import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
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
import { LivestockForm, LivestockPhotoManager } from '@/features/manage-livestock';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';

export function MyLivestockPage() {
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const listingsQuery = useQuery({ queryKey: livestockQueryKeys.myListings, queryFn: fetchMyLivestock });
  const listings = listingsQuery.data?.items ?? [];

  const invalidate = async () => { await queryClient.invalidateQueries({ queryKey: livestockQueryKeys.all }); };

  const resubmit = useMutation({ mutationFn: (id: string) => resubmitLivestock(id), onSuccess: invalidate });
  const setStatus = useMutation({ mutationFn: ({ id, status }: { id: string; status: LivestockListingStatus }) => updateLivestockStatus(id, status), onSuccess: invalidate });

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-2xl font-bold">Mening e'lonlarim</h1><p className="text-sm text-muted-foreground">Chorva e'lonlarini boshqaring.</p></div>
        <Button onClick={() => { setCreating((v) => !v); setEditingId(null); }}>{creating ? 'Bekor qilish' : 'E\'lon yaratish'}</Button>
      </header>

      {creating ? <Card className="mb-6"><CardContent className="p-6"><h2 className="mb-4 text-lg font-semibold">Yangi e'lon</h2><LivestockForm mode="create" onSaved={() => setCreating(false)} onCancel={() => setCreating(false)} /></CardContent></Card> : null}

      {listingsQuery.isLoading ? (
        <p role="status" className="py-12 text-center text-muted-foreground">Yuklanmoqda…</p>
      ) : listingsQuery.isError ? (
        <div role="alert" className="py-12 text-center"><p className="text-destructive">Yuklashda xatolik.</p><Button variant="outline" className="mt-4" onClick={() => listingsQuery.refetch()}>Qayta urinish</Button></div>
      ) : listings.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">Hozircha e'lonlar yo'q.</p>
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
    <Card><CardContent className="space-y-3 p-5">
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
        <div className="rounded-md border p-4 space-y-4">
          <LivestockForm mode="edit" existing={listing} onSaved={onCancelEdit} onCancel={onCancelEdit} />
          <LivestockPhotoManager listingId={listing.id} photos={listing.photos} />
        </div>
      ) : null}
    </CardContent></Card>
  );
}
