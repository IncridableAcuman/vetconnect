import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Lock } from 'lucide-react';
import { resetPassword } from '@/entities/user/api';
import { ApiClientError } from '@/shared/api/apiClient';
import { useI18n } from '@/shared/i18n';
import { Button } from '@/shared/ui/button';
import { AuthCard } from '@/features/auth-shared/ui/AuthCard';
import { AUTH_INPUT_CLASS, AuthField } from '@/features/auth-shared/ui/AuthField';
import { PasswordInput } from '@/features/auth-shared/ui/PasswordInput';
import {
  resetPasswordSchema,
  type ResetPasswordValues,
} from '@/features/account-security/model/passwordSchemas';

/**
 * Public reset page. The token comes from the emailed link (`?token=...`) and
 * is validated by the backend together with expiry and single-use state.
 */
export function ResetPasswordPage() {
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showPasswords, setShowPasswords] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, newPassword: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await resetPassword(values);
      setDone(true);
    } catch (error) {
      if (error instanceof ApiClientError && error.code === 'INVALID_PASSWORD_RESET_TOKEN') {
        setFormError(t.auth.resetPasswordInvalid);
      } else {
        setFormError(
          error instanceof ApiClientError
            ? error.message
            : 'Parolni yangilashda xatolik yuz berdi. Qayta urinib ko‘ring.',
        );
      }
    }
  });

  return (
    <section className="flex min-h-[70vh] w-full items-center justify-center px-4 py-6 lg:px-0 lg:py-8">
      <AuthCard>
        <h1 className="text-center text-2xl font-extrabold text-ink">
          {t.auth.resetPasswordTitle}
        </h1>
        <p className="text-center text-[14px] leading-relaxed text-muted-foreground">
          {t.auth.resetPasswordDescription}
        </p>

        {token.length === 0 ? (
          <InvalidTokenState message={t.auth.resetPasswordInvalid} backLabel={t.auth.backToLogin} />
        ) : done ? (
          <div role="status" className="space-y-4">
            <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-4 text-[14px] text-primary">
              <p className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {t.auth.resetPasswordSuccessTitle}
              </p>
              <p className="mt-1 leading-relaxed">{t.auth.resetPasswordSuccessText}</p>
            </div>
            <Link
              to="/login"
              className="flex items-center justify-center gap-2 text-[14px] font-bold text-primary underline-offset-4 hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {t.auth.backToLogin}
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className="space-y-5">
            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-[14px] font-medium text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            ) : null}

            <AuthField
              id="reset-new-password"
              label={t.auth.resetPasswordNewLabel}
              icon={<Lock />}
              error={errors.newPassword?.message}
            >
              <PasswordInput
                id="reset-new-password"
                autoComplete="new-password"
                placeholder={t.auth.passwordPlaceholder}
                aria-invalid={errors.newPassword ? 'true' : 'false'}
                showPassword={showPasswords}
                onTogglePassword={() => setShowPasswords((value) => !value)}
                {...register('newPassword')}
                className={AUTH_INPUT_CLASS}
              />
            </AuthField>

            <AuthField
              id="reset-confirm-password"
              label={t.auth.resetPasswordConfirmLabel}
              icon={<Lock />}
              error={errors.confirmPassword?.message}
            >
              <PasswordInput
                id="reset-confirm-password"
                autoComplete="new-password"
                placeholder={t.auth.passwordPlaceholder}
                aria-invalid={errors.confirmPassword ? 'true' : 'false'}
                showPassword={showPasswords}
                onTogglePassword={() => setShowPasswords((value) => !value)}
                {...register('confirmPassword')}
                className={AUTH_INPUT_CLASS}
              />
            </AuthField>

            <input type="hidden" {...register('token')} />

            <Button
              type="submit"
              size="lg"
              disabled={isSubmitting}
              className="h-[52px] w-full rounded-xl text-base font-bold"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  {t.auth.resetPasswordSaving}
                </>
              ) : (
                t.auth.resetPasswordSubmit
              )}
            </Button>
          </form>
        )}
      </AuthCard>
    </section>
  );
}

function InvalidTokenState({ message, backLabel }: { message: string; backLabel: string }) {
  return (
    <div className="space-y-4">
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-[14px] font-medium text-destructive"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      <Link
        to="/forgot-password"
        className="flex items-center justify-center gap-2 text-[14px] font-bold text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {backLabel}
      </Link>
    </div>
  );
}
