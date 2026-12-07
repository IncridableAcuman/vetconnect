import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { AlertCircle, ArrowRight, Loader2, Lock, Phone } from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { useI18n } from '@/shared/i18n';
import { AuthField, AUTH_INPUT_CLASS } from '@/features/auth-shared/ui/AuthField';
import { PasswordInput } from '@/features/auth-shared/ui/PasswordInput';
import { loginSchema, type LoginFormValues } from '../model/loginSchema';

interface LoginFormProps {
  onSuccess: () => void;
}

export function LoginForm({ onSuccess }: LoginFormProps) {
  const { login } = useAuth();
  const { t } = useI18n();
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { phoneNumber: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await login(values);
      onSuccess();
    } catch (error) {
      setFormError(
        error instanceof ApiClientError
          ? error.message
          : 'Kirishda xatolik yuz berdi. Qayta urinib ko‘ring.',
      );
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3.5 text-[15px] font-medium text-destructive"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      ) : null}

      <AuthField
        id="login-phone"
        label={t.auth.phoneLabel}
        icon={<Phone />}
        error={errors.phoneNumber?.message}
      >
        <Input
          id="login-phone"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          placeholder={t.auth.phonePlaceholder}
          aria-invalid={errors.phoneNumber ? 'true' : 'false'}
          aria-describedby={errors.phoneNumber ? 'login-phone-error' : undefined}
          {...register('phoneNumber')}
          className={AUTH_INPUT_CLASS}
        />
      </AuthField>

      <AuthField
        id="login-password"
        label={t.auth.passwordLabel}
        icon={<Lock />}
        error={errors.password?.message}
      >
        <PasswordInput
          id="login-password"
          autoComplete="current-password"
          placeholder={t.auth.passwordPlaceholder}
          aria-invalid={errors.password ? 'true' : 'false'}
          aria-describedby={errors.password ? 'login-password-error' : undefined}
          showPassword={showPassword}
          onTogglePassword={() => setShowPassword((value) => !value)}
          {...register('password')}
          className={AUTH_INPUT_CLASS}
        />
      </AuthField>

      <Button
        type="submit"
        size="lg"
        disabled={isSubmitting}
        className="h-[54px] w-full rounded-xl bg-gradient-to-r from-primary to-[#127a4a] text-base font-bold shadow-lg shadow-primary/30 transition-all duration-200 hover:shadow-xl hover:shadow-primary/40 hover:brightness-105 active:scale-[0.99]"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            {t.auth.loggingIn}
          </>
        ) : (
          <>
            {t.auth.loginButton}
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </>
        )}
      </Button>
    </form>
  );
}
