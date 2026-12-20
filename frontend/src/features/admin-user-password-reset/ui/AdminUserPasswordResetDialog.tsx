import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  adminUserName,
  initiateAdminUserPasswordReset,
  type AdminUserSummary,
} from '@/entities/admin-user';
import { ApiClientError } from '@/shared/api/apiClient';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';

interface AdminUserPasswordResetDialogProps {
  user: Pick<AdminUserSummary, 'id' | 'firstName' | 'lastName'> | null;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

const expiryFormatter = new Intl.DateTimeFormat('uz-UZ', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * Confirms an admin-initiated password reset. The response carries no token;
 * the raw single-use link is passed only to the configured delivery channel.
 */
export function AdminUserPasswordResetDialog({
  user,
  onClose,
  onSuccess,
}: AdminUserPasswordResetDialogProps) {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) setError(null);
  }, [user]);

  const mutation = useMutation({
    mutationFn: () => initiateAdminUserPasswordReset(user!.id),
    onSuccess: (result) => {
      const name = adminUserName(user!);
      const expires = expiryFormatter.format(new Date(result.expiresAt));
      onClose();
      onSuccess?.(
        `${name} uchun parolni tiklash havolasi yaratildi (bir martalik, ${expires} gacha amal qiladi). Havolani yetkazish uchun email yuborish kanali sozlangan bo‘lishi kerak.`,
      );
    },
    onError: (err) => setError(describeResetError(err)),
  });

  if (!user) return null;

  return (
    <>
      <ConfirmDialog
        open={!error}
        title="Parolni tiklashni boshlash"
        description={`${adminUserName(user)} uchun bir martalik parol tiklash havolasini yaratasizmi? Havola amal qilish muddati tugagach yoki birinchi ishlatilgandan keyin kuchga kirmaydi va foydalanuvchining barcha sessiyalari yakunlanadi.`}
        confirmLabel="Havola yaratish"
        pending={mutation.isPending}
        onCancel={onClose}
        onConfirm={() => mutation.mutate()}
      />
      {error ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/40 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="password-reset-error-title"
            className="w-full max-w-md rounded-2xl border border-line bg-white p-5 shadow-xl"
          >
            <h2 id="password-reset-error-title" className="text-lg font-bold text-ink">
              Parolni tiklab bo‘lmadi
            </h2>
            <p className="mt-2 text-sm text-danger">{error}</p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 items-center justify-center rounded-md border border-line bg-white px-4 text-sm font-semibold text-ink"
              >
                Yopish
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function describeResetError(error: unknown): string {
  if (!(error instanceof ApiClientError)) {
    return 'Parolni tiklashni boshlashda xatolik yuz berdi.';
  }
  switch (error.status) {
    case 403:
      return "Bu amalni bajarish uchun ruxsat yo'q.";
    case 404:
      return 'Foydalanuvchi topilmadi.';
    default:
      return error.message || 'Parolni tiklashni boshlashda xatolik yuz berdi.';
  }
}
