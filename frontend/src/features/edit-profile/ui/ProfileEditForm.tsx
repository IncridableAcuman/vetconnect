import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { userQueryKeys } from '@/entities/user/api';
import type { UserProfile } from '@/entities/user/model';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { profileSchema, type ProfileFormValues } from '../model/profileSchema';

interface ProfileEditFormProps {
  profile: UserProfile;
}

const FORM_FIELDS: readonly FieldPath<ProfileFormValues>[] = [
  'firstName',
  'lastName',
  'email',
];

/**
 * Profile edit form. Only fields the backend `PUT /users/me` accepts are
 * editable (first name, last name, optional email); the phone number is
 * immutable by contract and is displayed read-only elsewhere.
 *
 * The success state is shown only after the API confirms the update, and the
 * TanStack Query cache plus the auth session are refreshed with the response.
 */
export function ProfileEditForm({ profile }: ProfileEditFormProps) {
  const { updateProfile } = useAuth();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: profile.firstName,
      lastName: profile.lastName,
      email: profile.email ?? '',
    },
  });

  // Keep the form in sync when fresh profile data arrives from the API.
  useEffect(() => {
    reset({
      firstName: profile.firstName,
      lastName: profile.lastName,
      email: profile.email ?? '',
    });
  }, [profile.firstName, profile.lastName, profile.email, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setSuccessMessage(null);

    try {
      const updated = await updateProfile({
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email ? values.email : undefined,
      });

      queryClient.setQueryData(userQueryKeys.current, updated);
      reset({
        firstName: updated.firstName,
        lastName: updated.lastName,
        email: updated.email ?? '',
      });
      setSuccessMessage('Profil muvaffaqiyatli yangilandi.');
    } catch (error) {
      if (error instanceof ApiClientError) {
        let matchedField = false;
        for (const detail of error.fieldErrors) {
          if (FORM_FIELDS.includes(detail.field as FieldPath<ProfileFormValues>)) {
            setError(detail.field as FieldPath<ProfileFormValues>, {
              type: 'server',
              message: detail.message,
            });
            matchedField = true;
          }
        }
        if (!matchedField) {
          setFormError(error.message);
        }
        return;
      }
      setFormError('Profilni yangilashda xatolik yuz berdi.');
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={isSubmitting}>
      {formError ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-[13px] font-medium text-danger"
        >
          {formError}
        </p>
      ) : null}

      {successMessage ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-success/25 bg-success-soft px-3.5 py-2.5 text-[13px] font-medium text-success"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {successMessage}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="profile-first-name">Ism</Label>
          <Input
            id="profile-first-name"
            autoComplete="given-name"
            aria-invalid={errors.firstName ? 'true' : 'false'}
            aria-describedby={errors.firstName ? 'profile-first-name-error' : undefined}
            className="h-11"
            disabled={isSubmitting}
            {...register('firstName')}
          />
          {errors.firstName ? (
            <p
              id="profile-first-name-error"
              role="alert"
              className="text-[12.5px] font-medium text-danger"
            >
              {errors.firstName.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="profile-last-name">Familiya</Label>
          <Input
            id="profile-last-name"
            autoComplete="family-name"
            aria-invalid={errors.lastName ? 'true' : 'false'}
            aria-describedby={errors.lastName ? 'profile-last-name-error' : undefined}
            className="h-11"
            disabled={isSubmitting}
            {...register('lastName')}
          />
          {errors.lastName ? (
            <p
              id="profile-last-name-error"
              role="alert"
              className="text-[12.5px] font-medium text-danger"
            >
              {errors.lastName.message}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="profile-email">Elektron pochta</Label>
        <Input
          id="profile-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="masalan: ism@example.uz"
          aria-invalid={errors.email ? 'true' : 'false'}
          aria-describedby={errors.email ? 'profile-email-error' : 'profile-email-hint'}
          className="h-11"
          disabled={isSubmitting}
          {...register('email')}
        />
        {errors.email ? (
          <p
            id="profile-email-error"
            role="alert"
            className="text-[12.5px] font-medium text-danger"
          >
            {errors.email.message}
          </p>
        ) : (
          <p id="profile-email-hint" className="text-[12px] text-muted-foreground">
            Ixtiyoriy. Bo‘sh qoldirilsa, hisobga elektron pochta bog‘lanmaydi.
          </p>
        )}
      </div>

      <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-end">
        <Button
          type="button"
          variant="outline"
          asChild
          className="h-11 rounded-full sm:w-auto"
        >
          <Link to="/profile/me">Bekor qilish</Link>
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting}
          className="h-11 rounded-full sm:min-w-[140px]"
        >
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4" aria-hidden="true" />
          )}
          {isSubmitting ? 'Saqlanmoqda…' : 'Saqlash'}
        </Button>
      </div>
    </form>
  );
}
