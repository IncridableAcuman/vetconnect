import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  activateVeterinarian,
  approveVeterinarian,
  deactivateVeterinarian,
  rejectVeterinarian,
  restoreVeterinarian,
  softDeleteVeterinarian,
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
  active?: boolean;
  deletedAt?: string | null;
  onReviewed?: (profile: VeterinaryModerationProfile) => void;
}

/**
 * Admin moderation and lifecycle actions for one veterinary profile. The UI
 * mirrors (but never replaces) the backend contract: approve only from PENDING,
 * reject from PENDING/APPROVED, activate/deactivate/soft-delete for non-deleted
 * profiles, and restore for deleted profiles.
 */
export function VeterinarianModerationActions({
  profileId,
  approvalStatus,
  active = true,
  deletedAt = null,
  onReviewed,
}: VeterinarianModerationActionsProps) {
  const queryClient = useQueryClient();
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [confirmToggleActive, setConfirmToggleActive] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [rejectMode, setRejectMode] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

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

  const toggleActiveMutation = useMutation({
    mutationFn: () => (active ? deactivateVeterinarian(profileId) : activateVeterinarian(profileId)),
    onSuccess: async (profile) => {
      setConfirmToggleActive(false);
      setFormError(null);
      setFeedback(profile.active ? 'Profil faollashtirildi.' : 'Profil nofaol qilindi.');
      await invalidate();
      onReviewed?.(profile);
    },
    onError: (error) => {
      setConfirmToggleActive(false);
      setFormError(messageOf(error));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => softDeleteVeterinarian(profileId),
    onSuccess: async () => {
      setConfirmDelete(false);
      setFormError(null);
      setFeedback('Profil o‘chirildi.');
      await invalidate();
    },
    onError: (error) => {
      setConfirmDelete(false);
      setFormError(messageOf(error));
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () => restoreVeterinarian(profileId),
    onSuccess: async (profile) => {
      setConfirmRestore(false);
      setFormError(null);
      setFeedback('Profil tiklandi.');
      await invalidate();
      onReviewed?.(profile);
    },
    onError: (error) => {
      setConfirmRestore(false);
      setFormError(messageOf(error));
    },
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

  const isDeleted = Boolean(deletedAt);
  const busy =
    approveMutation.isPending ||
    rejectMutation.isPending ||
    toggleActiveMutation.isPending ||
    deleteMutation.isPending ||
    restoreMutation.isPending;
  const canApprove = !isDeleted && approvalStatus === 'PENDING';
  const canReject = !isDeleted && (approvalStatus === 'PENDING' || approvalStatus === 'APPROVED');

  return (
    <div className="space-y-3">
      {formError ? (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      {feedback ? (
        <p role="status" className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-sm text-primary">
          {feedback}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {canApprove ? (
          <Button
            type="button"
            onClick={() => {
              setFormError(null);
              setFeedback(null);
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
        {!isDeleted ? (
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setFormError(null);
                setFeedback(null);
                setConfirmToggleActive(true);
              }}
              disabled={busy}
            >
              {active ? 'Nofaol qilish' : 'Faollashtirish'}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border-destructive/40 text-destructive hover:bg-destructive/10"
              onClick={() => {
                setFormError(null);
                setFeedback(null);
                setConfirmDelete(true);
              }}
              disabled={busy}
            >
              O‘chirish
            </Button>
          </>
        ) : (
          <Button
            type="button"
            onClick={() => {
              setFormError(null);
              setFeedback(null);
              setConfirmRestore(true);
            }}
            disabled={busy}
          >
            Tiklash
          </Button>
        )}
      </div>

      {!isDeleted && !canApprove && !canReject ? (
        <p className="rounded-md border border-input bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
          Bu holatda moderatsiya amallari mavjud emas. Profil qayta yuborilishini egasi amalga oshiradi.
        </p>
      ) : null}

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

      <ConfirmDialog
        open={confirmToggleActive}
        title={active ? 'Profilni nofaol qilasizmi?' : 'Profilni faollashtirasizmi?'}
        description={
          active
            ? 'Nofaol qilingan profil ommaviy katalogda ko‘rinmaydi, lekin tasdiqlash holati saqlanadi.'
            : 'Faollashtirilgach tasdiqlangan profil yana ommaviy katalogda ko‘rinadi.'
        }
        confirmLabel={active ? 'Nofaol qilish' : 'Faollashtirish'}
        pending={toggleActiveMutation.isPending}
        onConfirm={() => toggleActiveMutation.mutate()}
        onCancel={() => setConfirmToggleActive(false)}
      />

      <ConfirmDialog
        open={confirmDelete}
        title="Ushbu veterinar profilini o‘chirasizmi?"
        description="Profil ommaviy katalogdan yashiriladi va keyinchalik tiklash mumkin bo‘ladi."
        confirmLabel="O‘chirish"
        pending={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setConfirmDelete(false)}
      />

      <ConfirmDialog
        open={confirmRestore}
        title="O‘chirilgan profilni tiklaysizmi?"
        description="Profil avvalgi tasdiqlash holati bilan tiklanadi."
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
    if (error.status === 404) return 'Profil topilmadi yoki o‘chirilgan.';
    if (error.status === 422) return `Holat o‘zgarishi mumkin emas: ${error.message}`;
    return error.message;
  }
  return 'Amalni bajarishda xatolik yuz berdi.';
}
