import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  ACCOUNT_STATUS_LABELS,
  adminUserQueryKeys,
  adminUserName,
  blockAdminUser,
  unblockAdminUser,
  type AdminUserAction,
  type AdminUserSummary,
} from '@/entities/admin-user';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';

const MAX_REASON_LENGTH = 2000;

interface AdminUserModerationDialogProps {
  open: boolean;
  action: AdminUserAction;
  user: Pick<AdminUserSummary, 'id' | 'firstName' | 'lastName' | 'accountStatus'> | null;
  onClose: () => void;
  /** Called after a successful moderation so the page can show a notification. */
  onSuccess?: (message: string) => void;
}

/**
 * Reason dialog for blocking or unblocking an account. Block requires a reason
 * of at least 3 characters; unblock reason is optional. Server errors (403/404/409)
 * are translated into actionable messages.
 */
export function AdminUserModerationDialog({
  open,
  action,
  user,
  onClose,
  onSuccess,
}: AdminUserModerationDialogProps) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setFieldError(null);
    }
  }, [open, action, user?.id]);

  const isBlock = action === 'block';
  const mutation = useMutation({
    mutationFn: () =>
      isBlock
        ? blockAdminUser(user!.id, reason.trim())
        : unblockAdminUser(user!.id, reason),
    onSuccess: async () => {
      const name = adminUserName(user!);
      await queryClient.invalidateQueries({ queryKey: adminUserQueryKeys.all });
      onClose();
      onSuccess?.(isBlock ? `${name} bloklandi.` : `${name} blokdan chiqarildi.`);
    },
  });

  useEffect(() => {
    if (open) mutation.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, action, user?.id]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !mutation.isPending) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, mutation.isPending, onClose]);

  if (!open || !user) return null;

  const submit = () => {
    const trimmed = reason.trim();
    if (isBlock && trimmed.length < 3) {
      setFieldError("Bloklash sababi kamida 3 belgidan iborat bo'lishi kerak");
      return;
    }
    if (trimmed.length > MAX_REASON_LENGTH) {
      setFieldError(`Sabab ${MAX_REASON_LENGTH} belgidan oshmasligi kerak`);
      return;
    }
    setFieldError(null);
    mutation.mutate();
  };

  const title = isBlock ? 'Foydalanuvchini bloklash' : 'Blokdan chiqarish';
  const description = isBlock
    ? `${adminUserName(user)} (${ACCOUNT_STATUS_LABELS[user.accountStatus]}) hisobini bloklaysizmi? Sabab majburiy.`
    : `${adminUserName(user)} hisobini blokdan chiqarasizmi? Sabab ixtiyoriy.`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-user-moderation-title"
        aria-describedby="admin-user-moderation-description"
        className="w-full max-w-md rounded-2xl border border-line bg-white p-5 shadow-xl"
      >
        <h2 id="admin-user-moderation-title" className="text-lg font-bold text-ink">
          {title}
        </h2>
        <p
          id="admin-user-moderation-description"
          className="mt-1 text-sm leading-relaxed text-muted-foreground"
        >
          {description}
        </p>

        <div className="mt-4 space-y-1.5">
          <Label htmlFor="admin-user-moderation-reason">
            {isBlock ? 'Sabab (majburiy)' : 'Sabab (ixtiyoriy)'}
          </Label>
          <Textarea
            id="admin-user-moderation-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={fieldError ? 'admin-user-moderation-error' : undefined}
            autoFocus
            maxLength={MAX_REASON_LENGTH}
            placeholder={
              isBlock
                ? 'Masalan: qoidabuzarlik yoki firibgarlik belgilari…'
                : 'Masalan: apellyatsiya qabul qilindi…'
            }
          />
          {fieldError ? (
            <p id="admin-user-moderation-error" role="alert" className="text-sm text-destructive">
              {fieldError}
            </p>
          ) : null}
        </div>

        {mutation.isError ? (
          <p
            role="alert"
            className="mt-3 rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger"
          >
            {describeModerationError(mutation.error)}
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
            className={isBlock ? 'bg-danger text-white hover:bg-danger/90' : undefined}
          >
            {mutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                Bajarilmoqda…
              </>
            ) : isBlock ? (
              'Bloklash'
            ) : (
              'Blokdan chiqarish'
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

function describeModerationError(error: unknown): string {
  if (!(error instanceof ApiClientError)) {
    return 'Amalni bajarishda xatolik yuz berdi.';
  }
  switch (error.status) {
    case 400:
      return error.message || "So'rov noto'g'ri. Sababni tekshiring.";
    case 403:
      if (error.code === 'CANNOT_BLOCK_SELF') return "O'zingizni bloklay olmaysiz.";
      if (error.code === 'ADMIN_ACCOUNT_PROTECTED')
        return 'Administrator hisobini bloklash mumkin emas.';
      return "Bu amalni bajarish uchun ruxsat yo'q.";
    case 404:
      return 'Foydalanuvchi topilmadi. Ro‘yxatni yangilang.';
    case 409:
      return 'Foydalanuvchi holati o‘zgargan yoki amal konfliktga uchradi. Ro‘yxatni yangilab qayta urinib ko‘ring.';
    default:
      return error.message || 'Amalni bajarishda xatolik yuz berdi.';
  }
}
