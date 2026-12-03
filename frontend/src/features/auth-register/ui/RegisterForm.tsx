import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useAuth } from '@/app/providers/AuthProvider';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { registerSchema, type RegisterFormValues } from '../model/registerSchema';

interface RegisterFormProps {
  onSuccess: () => void;
}

export function RegisterForm({ onSuccess }: RegisterFormProps) {
  const { register: registerUser } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      phoneNumber: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await registerUser({
        firstName: values.firstName,
        lastName: values.lastName,
        phoneNumber: values.phoneNumber,
        password: values.password,
        email: values.email ? values.email : undefined,
      });
      onSuccess();
    } catch (error) {
      setFormError(
        error instanceof ApiClientError
          ? error.message
          : 'Ro‘yxatdan o‘tishda xatolik yuz berdi. Qayta urinib ko‘ring.',
      );
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {formError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="register-first-name">Ism</Label>
          <Input
            id="register-first-name"
            autoComplete="given-name"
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
          <Label htmlFor="register-last-name">Familiya</Label>
          <Input
            id="register-last-name"
            autoComplete="family-name"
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
        <Label htmlFor="register-phone">Telefon raqami</Label>
        <Input
          id="register-phone"
          type="tel"
          autoComplete="tel"
          placeholder="+998901234567"
          aria-invalid={errors.phoneNumber ? 'true' : 'false'}
          {...register('phoneNumber')}
        />
        {errors.phoneNumber ? (
          <p role="alert" className="text-sm text-destructive">
            {errors.phoneNumber.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="register-email">Elektron pochta (ixtiyoriy)</Label>
        <Input
          id="register-email"
          type="email"
          autoComplete="email"
          aria-invalid={errors.email ? 'true' : 'false'}
          {...register('email')}
        />
        {errors.email ? (
          <p role="alert" className="text-sm text-destructive">
            {errors.email.message}
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="register-password">Parol</Label>
          <Input
            id="register-password"
            type="password"
            autoComplete="new-password"
            aria-invalid={errors.password ? 'true' : 'false'}
            {...register('password')}
          />
          {errors.password ? (
            <p role="alert" className="text-sm text-destructive">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="register-confirm-password">Parolni tasdiqlash</Label>
          <Input
            id="register-confirm-password"
            type="password"
            autoComplete="new-password"
            aria-invalid={errors.confirmPassword ? 'true' : 'false'}
            {...register('confirmPassword')}
          />
          {errors.confirmPassword ? (
            <p role="alert" className="text-sm text-destructive">
              {errors.confirmPassword.message}
            </p>
          ) : null}
        </div>
      </div>

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? 'Ro‘yxatdan o‘tilmoqda…' : 'Ro‘yxatdan o‘tish'}
      </Button>
    </form>
  );
}
