import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Loader2, Mail } from 'lucide-react';
import { requestPasswordReset } from '@/entities/user/api';
import { ApiClientError } from '@/shared/api/apiClient';
import { useI18n } from '@/shared/i18n';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { AuthCard } from '@/features/auth-shared/ui/AuthCard';
import { AUTH_INPUT_CLASS, AuthField } from '@/features/auth-shared/ui/AuthField';
import {
  forgotPasswordSchema,
  type ForgotPasswordValues,
} from '@/features/account-security/model/passwordSchemas';

/**
 * Public request page. The backend always answers 204, so the success state
 * deliberately does not claim that the address exists.
 */
export function ForgotPasswordPage() {
  const { t } = useI18n();
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await requestPasswordReset(values);
      setSent(true);
    } catch (error) {
      setFormError(
        error instanceof ApiClientError
          ? error.message
          : 'So‘rovni yuborishda xatolik yuz berdi. Qayta urinib ko‘ring.',
      );
    }
  });

  return (
    <section className="flex min-h-[70vh] w-full items-center justify-center px-4 py-6 lg:px-0 lg:py-8">
      <AuthCard>
        <h1 className="text-center text-2xl font-extrabold text-ink">
          {t.auth.forgotPasswordTitle}
        </h1>
        <p className="text-center text-[14px] leading-relaxed text-muted-foreground">
          {t.auth.forgotPasswordDescription}
        </p>

        {sent ? (
          <div role="status" className="space-y-4">
            <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-4 text-[14px] text-primary">
              <p className="font-bold">{t.auth.forgotPasswordSentTitle}</p>
              <p className="mt-1 leading-relaxed">{t.auth.forgotPasswordSentText}</p>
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
              id="forgot-email"
              label={t.auth.forgotPasswordEmailLabel}
              icon={<Mail />}
              error={errors.email?.message}
            >
              <Input
                id="forgot-email"
                type="email"
                autoComplete="email"
                placeholder={t.auth.emailPlaceholder}
                aria-invalid={errors.email ? 'true' : 'false'}
                {...register('email')}
                className={AUTH_INPUT_CLASS}
              />
            </AuthField>

            <Button
              type="submit"
              size="lg"
              disabled={isSubmitting}
              className="h-[52px] w-full rounded-xl text-base font-bold"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  {t.auth.forgotPasswordSending}
                </>
              ) : (
                t.auth.forgotPasswordSubmit
              )}
            </Button>

            <Link
              to="/login"
              className="flex items-center justify-center gap-2 text-[14px] font-bold text-primary underline-offset-4 hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {t.auth.backToLogin}
            </Link>
          </form>
        )}
      </AuthCard>
    </section>
  );
}
