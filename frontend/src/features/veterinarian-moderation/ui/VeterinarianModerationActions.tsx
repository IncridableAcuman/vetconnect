import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  approveVeterinarian,
  rejectVeterinarian,
  veterinarianQueryKeys,
  type ApprovalStatus,
  type VeterinaryModerationProfile,
} from '@/entities/veterinarian';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';

interface VeterinarianModerationActionsProps {
  profileId: string;
  approvalStatus: ApprovalStatus;
  onReviewed?: (profile: VeterinaryModerationProfile) => void;
}

/**
 * Admin moderation actions for one veterinary profile. The UI mirrors (but never
 * replaces) the backend contract: approve only from PENDING, reject from
 * PENDING/APPROVED, no admin action once REJECTED (the owner resubmits).
 */
export function VeterinarianModerationActions({
  profileId,
  approvalStatus,
  onReviewed,
}: VeterinarianModerationActionsProps) {
  const queryClient = useQueryClient();
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [rejectMode, setRejectMode] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: veterinarianQueryKeys.all });
  };

  const approveMutation = useMutation({
    mutationFn: () => approveVeterinarian(profileId),
    onSuccess: async (profile) => {
      setConfirmApprove(false);
      setFormError(null);
      await invalidate();
      onReviewed?.(profile);
    },
    onError: (error) => {
      setConfirmApprove(false);
      setFormError(messageOf(error));
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (reason: string) => rejectVeterinarian(profileId, reason),
    onSuccess: async (profile) => {
      setReason('');
      setRejectMode(false);
      setFormError(null);
      await invalidate();
      onReviewed?.(profile);
    },
    onError: (error) => setFormError(messageOf(error)),
  });

  const submitReject = () => {
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setReasonError('Rad etish sababi kamida 3 belgidan iborat bo\'lishi kerak');
      return;
    }
    setReasonError(null);
    setFormError(null);
    rejectMutation.mutate(trimmed);
  };

  const busy = approveMutation.isPending || rejectMutation.isPending;
  const canApprove = approvalStatus === 'PENDING';
  const canReject = approvalStatus === 'PENDING' || approvalStatus === 'APPROVED';

  return (
    <div className="space-y-3">
      {formError ? (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      ) : null}

      {canApprove || canReject ? (
        <div className="flex flex-wrap gap-2">
          {canApprove ? (
            <Button
              type="button"
              onClick={() => {
                setFormError(null);
                setConfirmApprove(true);
              }}
              disabled={busy}
            >
              {approveMutation.isPending ? 'Tasdiqlanmoqda…' : 'Tasdiqlash'}
            </Button>
          ) : null}
          {canReject ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setRejectMode((v) => !v)}
              disabled={busy}
            >
              Rad etish
            </Button>
          ) : null}
        </div>
      ) : (
        <p className="rounded-md border border-input bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
          Bu holatda moderatsiya amallari mavjud emas. Profil qayta yuborilishini egasi amalga oshiradi.
        </p>
      )}

      {rejectMode ? (
        <div className="space-y-2 rounded-md border border-input p-3">
          <Label htmlFor={`reject-reason-${profileId}`}>Rad etish sababi (majburiy)</Label>
          <Textarea
            id={`reject-reason-${profileId}`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={!!reasonError}
            placeholder="Profilni rad etish sababini aniq yozing…"
          />
          {reasonError ? (
            <p role="alert" className="text-sm text-destructive">{reasonError}</p>
          ) : null}
          <Button
            type="button"
            variant="outline"
            onClick={submitReject}
            disabled={rejectMutation.isPending}
          >
            {rejectMutation.isPending ? 'Yuborilmoqda…' : 'Rad etishni tasdiqlash'}
          </Button>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmApprove}
        title="Ushbu veterinar profilini tasdiqlaysizmi?"
        description="Tasdiqlangach profil ommaviy katalogda ko‘rinadi."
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
    if (error.status === 404) return 'Profil topilmadi yoki o‘chirilgan.';
    if (error.status === 422) return `Holat o‘zgarishi mumkin emas: ${error.message}`;
    return error.message;
  }
  return 'Amalni bajarishda xatolik yuz berdi.';
}
