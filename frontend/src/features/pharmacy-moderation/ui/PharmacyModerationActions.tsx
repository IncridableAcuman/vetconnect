import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  approvePharmacy,
  pharmacyQueryKeys,
  rejectPharmacy,
  type PharmacyModeration,
} from '@/entities/pharmacy';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';

interface PharmacyModerationActionsProps {
  branchId: string;
  onReviewed?: (branch: PharmacyModeration) => void;
}

export function PharmacyModerationActions({ branchId, onReviewed }: PharmacyModerationActionsProps) {
  const queryClient = useQueryClient();
  const [rejectMode, setRejectMode] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: pharmacyQueryKeys.all });
  };

  const approveMutation = useMutation({
    mutationFn: () => approvePharmacy(branchId),
    onSuccess: async (branch) => {
      setFormError(null);
      await invalidate();
      onReviewed?.(branch);
    },
    onError: (error) => setFormError(messageOf(error)),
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

  return (
    <div className="space-y-3">
      {formError ? (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={() => {
            setFormError(null);
            approveMutation.mutate();
          }}
          disabled={approveMutation.isPending || rejectMutation.isPending}
        >
          {approveMutation.isPending ? 'Tasdiqlanmoqda…' : 'Tasdiqlash'}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setRejectMode((v) => !v)}
          disabled={approveMutation.isPending || rejectMutation.isPending}
        >
          Rad etish
        </Button>
      </div>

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
    </div>
  );
}

function messageOf(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  return 'Amalni bajarishda xatolik yuz berdi.';
}
