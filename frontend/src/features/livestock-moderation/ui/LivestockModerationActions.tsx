import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CheckCircle2, CircleAlert, ShieldCheck, XCircle } from 'lucide-react';
import {
  approveLivestock,
  livestockQueryKeys,
  rejectLivestock,
  type LivestockApprovalStatus,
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
  onReviewed,
}: LivestockModerationActionsProps) {
  const queryClient = useQueryClient();
  const [confirmApprove, setConfirmApprove] = useState(false);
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

  const busy = approveMutation.isPending || rejectMutation.isPending;
  const canApprove = moderationStatus === 'PENDING';
  const canReject = moderationStatus === 'PENDING' || moderationStatus === 'APPROVED';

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

      {canApprove || canReject ? (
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
        </div>
      ) : (
        <p className="rounded-lg border border-line bg-subtle px-3 py-2 text-[12px] text-muted-foreground">
          Bu holatda moderatsiya amallari mavjud emas. E’lon qayta yuborilishini egasi amalga oshiradi.
        </p>
      )}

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
