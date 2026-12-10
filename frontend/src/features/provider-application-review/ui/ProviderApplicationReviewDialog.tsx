import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  approveProviderApplication,
  providerApplicationQueryKeys,
  rejectProviderApplication,
} from '@/entities/provider-application';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';

export type ProviderApplicationReviewAction = 'approve' | 'reject';

interface ProviderApplicationReviewTarget {
  id: string;
  applicantName: string;
}

interface ProviderApplicationReviewDialogProps {
  open: boolean;
  action: ProviderApplicationReviewAction;
  application: ProviderApplicationReviewTarget | null;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

/**
 * Confirmation dialog for approving or rejecting a provider application.
 * Rejection reason is validated client-side; the backend remains authoritative.
 */
export function ProviderApplicationReviewDialog({
  open,
  action,
  application,
  onClose,
  onSuccess,
}: ProviderApplicationReviewDialogProps) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setFieldError(null);
    }
  }, [open, action, application?.id]);

  const isReject = action === 'reject';
  const mutation = useMutation({
    mutationFn: () =>
      isReject
        ? rejectProviderApplication(application!.id, reason.trim())
        : approveProviderApplication(application!.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: providerApplicationQueryKeys.adminAll });
      onSuccess?.(
        isReject ? 'Ariza rad etildi.' : 'Ariza tasdiqlandi va PROVIDER roli berildi.',
      );
      onClose();
    },
  });

  useEffect(() => {
    if (open) mutation.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, action, application?.id]);

  if (!open || !application) return null;

  const submit = () => {
    if (isReject) {
      const trimmed = reason.trim();
      if (trimmed.length < 3) {
        setFieldError("Rad etish sababi kamida 3 belgidan iborat bo'lishi kerak");
        return;
      }
      if (trimmed.length > 2000) {
        setFieldError('Rad etish sababi 2000 belgidan oshmasligi kerak');
        return;
      }
    }
    setFieldError(null);
    mutation.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="provider-application-review-title"
        className="w-full max-w-md rounded-2xl border border-line bg-white p-5 shadow-xl"
      >
        <h2 id="provider-application-review-title" className="text-lg font-bold text-ink">
          {isReject ? 'Arizani rad etish' : 'Arizani tasdiqlash'}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {isReject
            ? `${application.applicantName} arizasini rad etasizmi? Sabab majburiy va arizachiga ko‘rsatiladi.`
            : `${application.applicantName} arizasini tasdiqlaysizmi? Tasdiqlansa, hisobga PROVIDER roli beriladi.`}
        </p>

        {isReject ? (
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="provider-application-reject-reason">Rad etish sababi (majburiy)</Label>
            <Textarea
              id="provider-application-reject-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              aria-invalid={Boolean(fieldError)}
              placeholder="Masalan: yuborilgan hujjatlar to‘liq emas…"
            />
            {fieldError ? (
              <p role="alert" className="text-sm text-destructive">
                {fieldError}
              </p>
            ) : null}
          </div>
        ) : null}

        {mutation.isError ? (
          <p
            role="alert"
            className="mt-3 rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger"
          >
            {describeReviewError(mutation.error)}
          </p>
        ) : null}

        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Bekor qilish
          </Button>
          <Button
            type="button"
            onClick={submit}
            disabled={mutation.isPending}
            className={isReject ? 'bg-danger text-white hover:bg-danger/90' : undefined}
          >
            {mutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                Bajarilmoqda…
              </>
            ) : isReject ? (
              'Rad etish'
            ) : (
              'Tasdiqlash'
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

function describeReviewError(error: unknown): string {
  if (!(error instanceof ApiClientError)) {
    return 'Amalni bajarishda xatolik yuz berdi.';
  }
  switch (error.status) {
    case 400:
      return error.message || "So'rov noto'g'ri. Kiritilgan ma'lumotni tekshiring.";
    case 403:
      return error.code === 'CANNOT_REVIEW_OWN_APPLICATION'
        ? "O'zingizning arizangizni ko'rib chiqa olmaysiz."
        : "Bu amalni bajarish uchun ruxsat yo'q.";
    case 404:
      return 'Ariza topilmadi. Ro‘yxatni yangilang.';
    case 409:
      return 'Ariza allaqachon ko‘rib chiqilgan yoki holati o‘zgargan. Ro‘yxatni yangilang.';
    default:
      return error.message || 'Amalni bajarishda xatolik yuz berdi.';
  }
}
