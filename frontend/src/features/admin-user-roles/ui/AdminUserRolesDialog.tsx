import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  ROLE_LABELS,
  adminUserName,
  adminUserQueryKeys,
  updateAdminUserRoles,
  type AdminUserSummary,
} from '@/entities/admin-user';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';

const ROLE_OPTIONS = ['USER', 'PROVIDER', 'ADMIN'] as const;
type Role = (typeof ROLE_OPTIONS)[number];

interface AdminUserRolesDialogProps {
  user: Pick<AdminUserSummary, 'id' | 'firstName' | 'lastName' | 'roles'> | null;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

/**
 * Role editor. Removing or granting ADMIN requires an explicit confirmation.
 * Final validation and last-admin protection are enforced by the backend.
 */
export function AdminUserRolesDialog({
  user,
  onClose,
  onSuccess,
}: AdminUserRolesDialogProps) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Role[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Role[] | null>(null);

  useEffect(() => {
    if (user) {
      setSelected(user.roles.filter((role): role is Role => ROLE_OPTIONS.includes(role as Role)));
      setError(null);
      setConfirming(null);
    }
  }, [user]);

  const mutation = useMutation({
    mutationFn: (roles: Role[]) => updateAdminUserRoles(user!.id, roles),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: adminUserQueryKeys.all });
      onClose();
      onSuccess?.(`${adminUserName(user!)} rollari yangilandi.`);
    },
    onError: (err) => {
      setConfirming(null);
      setError(describeRoleError(err));
    },
  });

  useEffect(() => {
    if (!user) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !mutation.isPending && !confirming) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [user, mutation.isPending, confirming, onClose]);

  if (!user) return null;

  const toggle = (role: Role, checked: boolean) => {
    setError(null);
    setSelected((current) =>
      checked ? [...current, role] : current.filter((item) => item !== role),
    );
  };

  const isSensitiveChange =
    selected.includes('ADMIN') !== user.roles.includes('ADMIN');

  const submit = () => {
    if (selected.length === 0) {
      setError('Kamida bitta rol tanlanishi shart.');
      return;
    }
    if (isSensitiveChange) {
      setConfirming(selected);
      return;
    }
    mutation.mutate(selected);
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-user-roles-title"
          className="w-full max-w-md rounded-2xl border border-line bg-white p-5 shadow-xl"
        >
          <h2 id="admin-user-roles-title" className="text-lg font-bold text-ink">
            Rollarni boshqarish
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {adminUserName(user)} uchun rollarni tanlang. Administrator rolini berish yoki olib
            tashlash alohida tasdiq talab qiladi.
          </p>

          <fieldset className="mt-4 space-y-2">
            <legend className="sr-only">Rollar</legend>
            {ROLE_OPTIONS.map((role) => (
              <label
                key={role}
                className="flex cursor-pointer items-center justify-between rounded-lg border border-line px-3 py-2 text-sm text-ink"
              >
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selected.includes(role)}
                    onChange={(event) => toggle(role, event.target.checked)}
                  />
                  {ROLE_LABELS[role]}
                </span>
                {role === 'ADMIN' ? (
                  <span className="text-[11px] font-semibold text-danger">Yuqori daraja</span>
                ) : null}
              </label>
            ))}
          </fieldset>

          {error ? (
            <p
              role="alert"
              className="mt-3 rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger"
            >
              {error}
            </p>
          ) : null}

          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
              Bekor qilish
            </Button>
            <Button type="button" onClick={submit} disabled={mutation.isPending}>
              {mutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  Saqlanmoqda…
                </>
              ) : (
                'Saqlash'
              )}
            </Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirming !== null}
        title="Rol o‘zgarishini tasdiqlash"
        description={`${adminUserName(user)} hisobining ADMIN roli o‘zgaradi. Bu uning tizimga kirish huquqlarini o‘zgartiradi. Davom etasizmi?`}
        confirmLabel="Tasdiqlash"
        pending={mutation.isPending}
        onCancel={() => setConfirming(null)}
        onConfirm={() => confirming && mutation.mutate(confirming)}
      />
    </>
  );
}

function describeRoleError(error: unknown): string {
  if (!(error instanceof ApiClientError)) {
    return 'Rolni yangilashda xatolik yuz berdi.';
  }
  if (error.code === 'LAST_ACTIVE_ADMIN') {
    return 'Oxirgi faol administratorning ADMIN rolini olib tashlab bo‘lmaydi.';
  }
  if (error.code === 'CANNOT_REMOVE_OWN_ADMIN_ROLE') {
    return 'O‘zingizning ADMIN rolingizni olib tashlay olmaysiz.';
  }
  switch (error.status) {
    case 400:
      return error.message || "Rol tanlovini tekshiring.";
    case 403:
      return "Bu amalni bajarish uchun ruxsat yo'q.";
    case 404:
      return 'Foydalanuvchi topilmadi.';
    case 409:
      return 'Rol o‘zgarishi konfliktga uchradi. Ro‘yxatni yangilab qayta urinib ko‘ring.';
    default:
      return error.message || 'Rolni yangilashda xatolik yuz berdi.';
  }
}
