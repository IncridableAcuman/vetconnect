import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Loader2, X } from 'lucide-react';
import {
  ROLE_LABELS,
  adminUserQueryKeys,
  createAdminUser,
  type CreateAdminUserInput,
} from '@/entities/admin-user';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import type { RoleName } from '@/shared/types/auth';
import {
  createUserSchema,
  type CreateUserFormValues,
} from '../model/createUserSchema';

const ROLE_OPTIONS: RoleName[] = ['USER', 'PROVIDER', 'ADMIN'];

interface CreateAdminUserDialogProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

/** ADMIN-only account creation dialog with validated form and role selection. */
export function CreateAdminUserDialog({
  open,
  onClose,
  onSuccess,
}: CreateAdminUserDialogProps) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<CreateUserFormValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      phoneNumber: '',
      email: '',
      password: '',
      roles: ['USER'],
    },
  });

  const mutation = useMutation({
    mutationFn: (input: CreateAdminUserInput) => createAdminUser(input),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: adminUserQueryKeys.all });
      onClose();
      onSuccess?.(`${created.firstName} ${created.lastName} yaratildi.`.trim());
    },
    onError: (error) => {
      setFormError(describeCreateError(error));
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        firstName: '',
        lastName: '',
        phoneNumber: '',
        email: '',
        password: '',
        roles: ['USER'],
      });
      setFormError(null);
      mutation.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !mutation.isPending) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, mutation.isPending, onClose]);

  if (!open) return null;

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    mutation.mutate({
      firstName: values.firstName,
      lastName: values.lastName,
      phoneNumber: values.phoneNumber,
      email: values.email?.trim() ? values.email.trim() : undefined,
      password: values.password,
      roles: values.roles,
    });
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-admin-user-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="create-admin-user-title" className="text-lg font-bold text-ink">
              Yangi foydalanuvchi
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Hisob ma’lumotlari va rollarni kiriting. Boshlang‘ich parol faqat sizga ko‘rinadi va
              saqlanmaydi.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Yopish"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <form onSubmit={onSubmit} noValidate className="mt-4 space-y-4">
          {formError ? (
            <p
              role="alert"
              className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger"
            >
              {formError}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="create-user-first-name">Ism</Label>
              <Input
                id="create-user-first-name"
                aria-invalid={Boolean(errors.firstName)}
                {...register('firstName')}
              />
              {errors.firstName ? (
                <p role="alert" className="text-sm text-destructive">
                  {errors.firstName.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="create-user-last-name">Familiya</Label>
              <Input
                id="create-user-last-name"
                aria-invalid={Boolean(errors.lastName)}
                {...register('lastName')}
              />
              {errors.lastName ? (
                <p role="alert" className="text-sm text-destructive">
                  {errors.lastName.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="create-user-phone">Telefon raqami</Label>
              <Input
                id="create-user-phone"
                type="tel"
                placeholder="+998901234567"
                aria-invalid={Boolean(errors.phoneNumber)}
                {...register('phoneNumber')}
              />
              {errors.phoneNumber ? (
                <p role="alert" className="text-sm text-destructive">
                  {errors.phoneNumber.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="create-user-email">Email (ixtiyoriy)</Label>
              <Input
                id="create-user-email"
                type="email"
                aria-invalid={Boolean(errors.email)}
                {...register('email')}
              />
              {errors.email ? (
                <p role="alert" className="text-sm text-destructive">
                  {errors.email.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="create-user-password">Boshlang‘ich parol</Label>
            <Input
              id="create-user-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.password)}
              {...register('password')}
            />
            <p className="text-[12px] text-muted-foreground">
              Kamida 8 belgi, bitta harf va bitta raqam.
            </p>
            {errors.password ? (
              <p role="alert" className="text-sm text-destructive">
                {errors.password.message}
              </p>
            ) : null}
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-ink">Rollar</legend>
            <Controller
              control={control}
              name="roles"
              render={({ field }) => (
                <div className="grid gap-2 sm:grid-cols-3">
                  {ROLE_OPTIONS.map((role) => {
                    const checked = field.value.includes(role);
                    return (
                      <label
                        key={role}
                        className="flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) => {
                            field.onChange(
                              event.target.checked
                                ? [...field.value, role]
                                : field.value.filter((item) => item !== role),
                            );
                          }}
                        />
                        {ROLE_LABELS[role]}
                      </label>
                    );
                  })}
                </div>
              )}
            />
            {errors.roles ? (
              <p role="alert" className="text-sm text-destructive">
                {errors.roles.message}
              </p>
            ) : null}
          </fieldset>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
              Bekor qilish
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  Yaratilmoqda…
                </>
              ) : (
                'Foydalanuvchi yaratish'
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function describeCreateError(error: unknown): string {
  if (!(error instanceof ApiClientError)) {
    return 'Foydalanuvchini yaratishda xatolik yuz berdi.';
  }
  if (error.code === 'PHONE_NUMBER_ALREADY_REGISTERED') {
    return 'Bu telefon raqami allaqachon ro‘yxatdan o‘tgan.';
  }
  if (error.code === 'EMAIL_ALREADY_REGISTERED') {
    return 'Bu email allaqachon ro‘yxatdan o‘tgan.';
  }
  switch (error.status) {
    case 400:
      return error.message || "Kiritilgan ma'lumotlarni tekshiring.";
    case 403:
      return "Bu amalni bajarish uchun ruxsat yo'q.";
    default:
      return error.message || 'Foydalanuvchini yaratishda xatolik yuz berdi.';
  }
}
