import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  activatePharmacy,
  approvePharmacy,
  deactivatePharmacy,
  pharmacyQueryKeys,
  rejectPharmacy,
  restorePharmacy,
  softDeletePharmacy,
  type PharmacyApprovalStatus,
  type PharmacyModeration,
} from '@/entities/pharmacy';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';

interface PharmacyModerationActionsProps {
  branchId: string;
  approvalStatus: PharmacyApprovalStatus;
  active?: boolean;
  deletedAt?: string | null;
  onReviewed?: (branch: PharmacyModeration) => void;
}

/**
 * Admin moderation and lifecycle actions for one pharmacy branch. The UI mirrors
 * (but never replaces) the backend contract: approve only from PENDING, reject
 * from PENDING/APPROVED, activate/deactivate/soft-delete for non-deleted
 * branches, and restore for deleted branches.
 */
export function PharmacyModerationActions({
  branchId,
  approvalStatus,
  active = true,
  deletedAt = null,
  onReviewed,
}: PharmacyModerationActionsProps) {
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
    await queryClient.invalidateQueries({ queryKey: pharmacyQueryKeys.all });
  };

  const approveMutation = useMutation({
    mutationFn: () => approvePharmacy(branchId),
    onSuccess: async (branch) => {
      setConfirmApprove(false);
      setFormError(null);
      await invalidate();
      onReviewed?.(branch);
    },
    onError: (error) => {
      setConfirmApprove(false);
      setFormError(messageOf(error));
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (reason: string) => rejectPharmacy(branchId, reason),
    onSuccess: async (branch) => {
      setReason('');
      setRejectMode(false);
      setFormError(null);
      await invalidate();
      onReviewed?.(branch);
    },
    onError: (error) => setFormError(messageOf(error)),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: () => (active ? deactivatePharmacy(branchId) : activatePharmacy(branchId)),
    onSuccess: async (branch) => {
      setConfirmToggleActive(false);
      setFormError(null);
      setFeedback(branch.active ? 'Filial faollashtirildi.' : 'Filial nofaol qilindi.');
      await invalidate();
      onReviewed?.(branch);
    },
    onError: (error) => {
      setConfirmToggleActive(false);
      setFormError(messageOf(error));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => softDeletePharmacy(branchId),
    onSuccess: async () => {
      setConfirmDelete(false);
      setFormError(null);
      setFeedback('Filial o‘chirildi.');
      await invalidate();
    },
    onError: (error) => {
      setConfirmDelete(false);
      setFormError(messageOf(error));
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () => restorePharmacy(branchId),
    onSuccess: async (branch) => {
      setConfirmRestore(false);
      setFormError(null);
      setFeedback('Filial tiklandi.');
      await invalidate();
      onReviewed?.(branch);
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
          Bu holatda moderatsiya amallari mavjud emas. Filial qayta yuborilishini egasi amalga oshiradi.
        </p>
      ) : null}

      {rejectMode ? (
        <div className="space-y-2 rounded-md border border-input p-3">
          <Label htmlFor={`reject-reason-${branchId}`}>Rad etish sababi (majburiy)</Label>
          <Textarea
            id={`reject-reason-${branchId}`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={!!reasonError}
            placeholder="Filialni rad etish sababini aniq yozing…"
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
        title="Ushbu dorixona filialini tasdiqlaysizmi?"
        description="Tasdiqlangach filial ommaviy katalogda ko‘rinadi."
        confirmLabel="Tasdiqlash"
        pending={approveMutation.isPending}
        onConfirm={() => approveMutation.mutate()}
        onCancel={() => setConfirmApprove(false)}
      />

      <ConfirmDialog
        open={confirmToggleActive}
        title={active ? 'Filialni nofaol qilasizmi?' : 'Filialni faollashtirasizmi?'}
        description={
          active
            ? 'Nofaol qilingan filial ommaviy katalogda ko‘rinmaydi, lekin tasdiqlash holati saqlanadi.'
            : 'Faollashtirilgach tasdiqlangan filial yana ommaviy katalogda ko‘rinadi.'
        }
        confirmLabel={active ? 'Nofaol qilish' : 'Faollashtirish'}
        pending={toggleActiveMutation.isPending}
        onConfirm={() => toggleActiveMutation.mutate()}
        onCancel={() => setConfirmToggleActive(false)}
      />

      <ConfirmDialog
        open={confirmDelete}
        title="Ushbu dorixona filialini o‘chirasizmi?"
        description="Filial ommaviy katalogdan yashiriladi va keyinchalik tiklash mumkin bo‘ladi."
        confirmLabel="O‘chirish"
        pending={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setConfirmDelete(false)}
      />

      <ConfirmDialog
        open={confirmRestore}
        title="O‘chirilgan filialni tiklaysizmi?"
        description="Filial avvalgi tasdiqlash holati bilan tiklanadi."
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
    if (error.status === 404) return 'Filial topilmadi yoki o‘chirilgan.';
    if (error.status === 422) return `Holat o‘zgarishi mumkin emas: ${error.message}`;
    return error.message;
  }
  return 'Amalni bajarishda xatolik yuz berdi.';
}
