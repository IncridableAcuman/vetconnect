import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CheckCircle2, CircleAlert, ShieldCheck, XCircle } from 'lucide-react';
import {
  activateAdminLivestock,
  approveLivestock,
  deactivateAdminLivestock,
  deleteAdminLivestock,
  livestockQueryKeys,
  rejectLivestock,
  restoreAdminLivestock,
  type LivestockApprovalStatus,
  type LivestockListingStatus,
  type LivestockModeration,
} from '@/entities/livestock';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';

const MIN_REASON = 3;
const MAX_REASON = 2000;

interface LivestockModerationActionsProps {
  listingId: string;
  moderationStatus: LivestockApprovalStatus;
  listingStatus?: LivestockListingStatus;
  deletedAt?: string | null;
  onReviewed?: (listing: LivestockModeration) => void;
}

/**
 * Admin moderation actions for one listing. The UI mirrors (but never replaces)
 * backend rules: approve only for PENDING, reject for PENDING/APPROVED, reason
 * trimmed to 3–2000 chars. The backend stays authoritative for transitions,
 * self-review and ownership.
 */
export function LivestockModerationActions({
  listingId,
  moderationStatus,
  listingStatus = 'ACTIVE',
  deletedAt = null,
  onReviewed,
}: LivestockModerationActionsProps) {
  const queryClient = useQueryClient();
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [confirmToggleActive, setConfirmToggleActive] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [rejectMode, setRejectMode] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: livestockQueryKeys.all });
  };

  const approveMutation = useMutation({
    mutationFn: () => approveLivestock(listingId),
    onSuccess: async (listing) => {
      setConfirmApprove(false);
      setFormError(null);
      setNotice('E’lon tasdiqlandi.');
      await invalidate();
      onReviewed?.(listing);
    },
    onError: (error) => {
      setConfirmApprove(false);
      setFormError(messageOf(error));
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (value: string) => rejectLivestock(listingId, value),
    onSuccess: async (listing) => {
      setReason('');
      setRejectMode(false);
      setReasonError(null);
      setFormError(null);
      setNotice('E’lon rad etildi va sabab egasiga ko‘rsatiladi.');
      await invalidate();
      onReviewed?.(listing);
    },
    onError: (error) => setFormError(messageOf(error)),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: () =>
      listingStatus === 'ACTIVE' ? deactivateAdminLivestock(listingId) : activateAdminLivestock(listingId),
    onSuccess: async (listing) => {
      setConfirmToggleActive(false);
      setFormError(null);
      setNotice(listing.listingStatus === 'ACTIVE' ? 'E’lon faollashtirildi.' : 'E’lon nofaol qilindi.');
      await invalidate();
      onReviewed?.(listing);
    },
    onError: (error) => {
      setConfirmToggleActive(false);
      setFormError(messageOf(error));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteAdminLivestock(listingId),
    onSuccess: async () => {
      setConfirmDelete(false);
      setFormError(null);
      setNotice('E’lon o‘chirildi.');
      await invalidate();
    },
    onError: (error) => {
      setConfirmDelete(false);
      setFormError(messageOf(error));
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () => restoreAdminLivestock(listingId),
    onSuccess: async (listing) => {
      setConfirmRestore(false);
      setFormError(null);
      setNotice('E’lon tiklandi.');
      await invalidate();
      onReviewed?.(listing);
    },
    onError: (error) => {
      setConfirmRestore(false);
      setFormError(messageOf(error));
    },
  });

  const submitReject = () => {
    const trimmed = reason.trim();
    if (trimmed.length < MIN_REASON) {
      setReasonError(`Rad etish sababi kamida ${MIN_REASON} belgidan iborat bo'lishi kerak`);
      return;
    }
    if (trimmed.length > MAX_REASON) {
      setReasonError(`Rad etish sababi ${MAX_REASON} belgidan oshmasligi kerak`);
      return;
    }
    setReasonError(null);
    setFormError(null);
    rejectMutation.mutate(trimmed);
  };

  const busy = approveMutation.isPending || rejectMutation.isPending
    || toggleActiveMutation.isPending || deleteMutation.isPending || restoreMutation.isPending;
  const isDeleted = Boolean(deletedAt);
  const canApprove = !isDeleted && moderationStatus === 'PENDING';
  const canReject = !isDeleted && (moderationStatus === 'PENDING' || moderationStatus === 'APPROVED');

  return (
    <div className="space-y-3">
      {notice ? (
        <p role="status" className="flex items-center gap-1.5 rounded-lg border border-success/20 bg-success-soft px-3 py-2 text-[12.5px] font-medium text-ink">
          <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" /> {notice}
        </p>
      ) : null}
      {formError ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-[12.5px] font-medium text-danger">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {formError}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {canApprove ? (
          <Button
            type="button"
            onClick={() => { setFormError(null); setConfirmApprove(true); }}
            disabled={busy}
          >
            <ShieldCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {approveMutation.isPending ? 'Tasdiqlanmoqda…' : 'Tasdiqlash'}
          </Button>
        ) : null}
        {canReject ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => setRejectMode((value) => !value)}
            disabled={busy}
            className="text-danger hover:text-danger"
          >
            <XCircle className="mr-1.5 h-4 w-4" aria-hidden="true" /> Rad etish
          </Button>
        ) : null}
        {!isDeleted ? (
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => { setFormError(null); setConfirmToggleActive(true); }}
              disabled={busy}
            >
              {listingStatus === 'ACTIVE' ? 'Nofaol qilish' : 'Faollashtirish'}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border-danger/40 text-danger hover:bg-danger-soft"
              onClick={() => { setFormError(null); setConfirmDelete(true); }}
              disabled={busy}
            >
              O‘chirish
            </Button>
          </>
        ) : (
          <Button
            type="button"
            onClick={() => { setFormError(null); setConfirmRestore(true); }}
            disabled={busy}
          >
            Tiklash
          </Button>
        )}
      </div>

      {!isDeleted && !canApprove && !canReject ? (
        <p className="rounded-lg border border-line bg-subtle px-3 py-2 text-[12px] text-muted-foreground">
          Bu holatda moderatsiya amallari mavjud emas. E’lon qayta yuborilishini egasi amalga oshiradi.
        </p>
      ) : null}

      {rejectMode ? (
        <div className="space-y-2 rounded-xl border border-line bg-white p-3">
          <Label htmlFor={`reject-reason-${listingId}`} className="text-[12.5px] font-semibold text-ink">
            Rad etish sababi <span className="text-danger">*</span>
          </Label>
          <Textarea
            id={`reject-reason-${listingId}`}
            value={reason}
            onChange={(event) => { setReason(event.target.value); setReasonError(null); }}
            aria-invalid={Boolean(reasonError)}
            placeholder="E'lonni rad etish sababini aniq yozing (egasi ko‘radi)…"
            rows={3}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted-foreground">{reason.trim().length}/{MAX_REASON}</span>
            <Button type="button" variant="outline" onClick={submitReject} disabled={rejectMutation.isPending}>
              {rejectMutation.isPending ? 'Yuborilmoqda…' : 'Rad etishni tasdiqlash'}
            </Button>
          </div>
          {reasonError ? <p role="alert" className="text-[12px] font-medium text-danger">{reasonError}</p> : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmApprove}
        title="Ushbu e’lonni tasdiqlaysizmi?"
        description="Tasdiqlangach e’lon ommaga ko‘rinadi (agar e’lon holati faol bo‘lsa)."
        confirmLabel="Tasdiqlash"
        pending={approveMutation.isPending}
        onConfirm={() => approveMutation.mutate()}
        onCancel={() => setConfirmApprove(false)}
      />

      <ConfirmDialog
        open={confirmToggleActive}
        title={listingStatus === 'ACTIVE' ? 'E’lonni nofaol qilasizmi?' : 'E’lonni faollashtirasizmi?'}
        description={
          listingStatus === 'ACTIVE'
            ? 'Nofaol e’lon ommaviy katalogda ko‘rinmaydi, lekin tasdiqlash holati saqlanadi.'
            : 'Faollashtirilgach tasdiqlangan e’lon yana ommaviy katalogda ko‘rinadi.'
        }
        confirmLabel={listingStatus === 'ACTIVE' ? 'Nofaol qilish' : 'Faollashtirish'}
        pending={toggleActiveMutation.isPending}
        onConfirm={() => toggleActiveMutation.mutate()}
        onCancel={() => setConfirmToggleActive(false)}
      />

      <ConfirmDialog
        open={confirmDelete}
        title="Ushbu e’lonni o‘chirasizmi?"
        description="E’lon ommaviy katalog va egasi panelidan yashiriladi, keyinchalik tiklash mumkin."
        confirmLabel="O‘chirish"
        pending={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setConfirmDelete(false)}
      />

      <ConfirmDialog
        open={confirmRestore}
        title="O‘chirilgan e’lonni tiklaysizmi?"
        description="E’lon avvalgi moderatsiya va e’lon holati bilan tiklanadi."
        confirmLabel="Tiklash"
        pending={restoreMutation.isPending}
        onConfirm={() => restoreMutation.mutate()}
        onCancel={() => setConfirmRestore(false)}
      />
    </div>
  );
}

function messageOf(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.status === 403) return error.message;
    if (error.status === 404) return 'E’lon topilmadi yoki o‘chirilgan.';
    if (error.status === 422) return `Holat o‘zgarishi mumkin emas: ${error.message}`;
    return error.message;
  }
  return 'Amalni bajarishda xatolik yuz berdi.';
}
