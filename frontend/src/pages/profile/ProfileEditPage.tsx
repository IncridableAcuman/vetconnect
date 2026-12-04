import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '@/app/providers/AuthProvider';
import { fetchCurrentUser, userQueryKeys } from '@/entities/user/api';
import { hasRole } from '@/entities/user/model';
import { LogoutButton } from '@/features/auth-logout/ui/LogoutButton';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

const profileSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(1, 'Ism kiritilishi shart')
    .max(60, 'Ism 60 belgidan oshmasligi kerak'),
  lastName: z
    .string()
    .trim()
    .min(1, 'Familiya kiritilishi shart')
    .max(60, 'Familiya 60 belgidan oshmasligi kerak'),
  email: z
    .string()
    .trim()
    .max(255, 'Elektron pochta juda uzun')
    .email('Elektron pochta manzili noto‘g‘ri')
    .optional()
    .or(z.literal('')),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const ROLE_LABELS: Record<string, string> = {
  USER: 'Foydalanuvchi',
  PROVIDER: 'Provayder',
  ADMIN: 'Administrator',
};

export function ProfileEditPage() {
  const { user, updateProfile } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const { data: profile } = useQuery({
    queryKey: userQueryKeys.current,
    queryFn: fetchCurrentUser,
    enabled: Boolean(user),
    initialData: user ?? undefined,
  });

  const current = profile ?? user;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: current?.firstName ?? '',
      lastName: current?.lastName ?? '',
      email: current?.email ?? '',
    },
  });

  useEffect(() => {
    if (current) {
      reset({
        firstName: current.firstName,
        lastName: current.lastName,
        email: current.email ?? '',
      });
    }
  }, [current, reset]);

  if (!current) {
    return null;
  }

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setSuccessMessage(null);
    try {
      await updateProfile({
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email ? values.email : undefined,
      });
      setSuccessMessage('Profil muvaffaqiyatli yangilandi.');
    } catch (error) {
      setFormError(
        error instanceof ApiClientError
          ? error.message
          : 'Profilni yangilashda xatolik yuz berdi.',
      );
    }
  });

  return (
    <section className="container max-w-3xl py-12">
      <Link
        to="/profile"
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
      >
        ← Bosh panelga qaytish
      </Link>

      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Profil</h1>
          <p className="mt-1 text-muted-foreground">
            Hisob ma’lumotlaringizni ko‘ring va yangilang.
          </p>
        </div>
        <LogoutButton />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{current.firstName} {current.lastName}</CardTitle>
          <CardDescription>{current.phoneNumber}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap gap-2">
            {current.roles.map((role) => (
              <span
                key={role}
                className="inline-flex items-center rounded-md bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
              >
                {ROLE_LABELS[role] ?? role}
              </span>
            ))}
            <span className="inline-flex items-center rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
              {current.accountStatus === 'ACTIVE' ? 'Faol' : 'Bloklangan'}
            </span>
          </div>

          <form onSubmit={onSubmit} noValidate className="space-y-4">
            {formError ? (
              <p
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              >
                {formError}
              </p>
            ) : null}
            {successMessage ? (
              <p
                role="status"
                className="rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-primary"
              >
                {successMessage}
              </p>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="profile-first-name">Ism</Label>
                <Input
                  id="profile-first-name"
                  aria-invalid={errors.firstName ? 'true' : 'false'}
                  {...register('firstName')}
                />
                {errors.firstName ? (
                  <p role="alert" className="text-sm text-destructive">
                    {errors.firstName.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile-last-name">Familiya</Label>
                <Input
                  id="profile-last-name"
                  aria-invalid={errors.lastName ? 'true' : 'false'}
                  {...register('lastName')}
                />
                {errors.lastName ? (
                  <p role="alert" className="text-sm text-destructive">
                    {errors.lastName.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-email">Elektron pochta (ixtiyoriy)</Label>
              <Input
                id="profile-email"
                type="email"
                aria-invalid={errors.email ? 'true' : 'false'}
                {...register('email')}
              />
              {errors.email ? (
                <p role="alert" className="text-sm text-destructive">
                  {errors.email.message}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Saqlanmoqda…' : 'Saqlash'}
              </Button>
              {!hasRole(current, 'PROVIDER') && !hasRole(current, 'ADMIN') ? (
                <Button type="button" variant="outline" asChild>
                  <Link to="/provider-application">Provayder bo‘lish</Link>
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}
