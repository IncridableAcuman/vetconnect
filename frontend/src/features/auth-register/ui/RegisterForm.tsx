import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { AlertCircle, ArrowRight, Loader2, Lock, Mail, Phone, User } from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { useI18n } from '@/shared/i18n';
import { AuthField, AUTH_INPUT_CLASS, AUTH_INPUT_CLASS_COMPACT } from '@/features/auth-shared/ui/AuthField';
import { PasswordInput } from '@/features/auth-shared/ui/PasswordInput';
import { registerSchema, type RegisterFormValues } from '../model/registerSchema';

interface RegisterFormProps {
  onSuccess: () => void;
}

/** Segment colours for the password-strength meter (index = level). */
const STRENGTH_BAR_CLASSES = ['bg-destructive', 'bg-amber-500', 'bg-emerald-500', 'bg-primary'] as const;

/** Rough 0–4 strength score based on length, case mix, digits and symbols. */
function getPasswordStrength(password: string): number {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return Math.min(4, Math.max(1, score));
}

export function RegisterForm({ onSuccess }: RegisterFormProps) {
  const { register: registerUser } = useAuth();
  const { t } = useI18n();
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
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

  const passwordValue = watch('password');
  const passwordStrength = getPasswordStrength(passwordValue);
  const strengthLabels = [
    t.auth.passwordStrengthWeak,
    t.auth.passwordStrengthMedium,
    t.auth.passwordStrengthGood,
    t.auth.passwordStrengthStrong,
  ] as const;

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

      <div className="grid gap-5 sm:grid-cols-2">
        <AuthField
          id="register-first-name"
          label={t.auth.firstNameLabel}
          icon={<User />}
          error={errors.firstName?.message}
        >
          <Input
            id="register-first-name"
            autoComplete="given-name"
            placeholder={t.auth.firstNamePlaceholder}
            aria-invalid={errors.firstName ? 'true' : 'false'}
            aria-describedby={errors.firstName ? 'register-first-name-error' : undefined}
            {...register('firstName')}
            className={AUTH_INPUT_CLASS_COMPACT}
          />
        </AuthField>

        <AuthField
          id="register-last-name"
          label={t.auth.lastNameLabel}
          icon={<User />}
          error={errors.lastName?.message}
        >
          <Input
            id="register-last-name"
            autoComplete="family-name"
            placeholder={t.auth.lastNamePlaceholder}
            aria-invalid={errors.lastName ? 'true' : 'false'}
            aria-describedby={errors.lastName ? 'register-last-name-error' : undefined}
            {...register('lastName')}
            className={AUTH_INPUT_CLASS_COMPACT}
          />
        </AuthField>
      </div>

      <AuthField
        id="register-phone"
        label={t.auth.phoneLabel}
        icon={<Phone />}
        error={errors.phoneNumber?.message}
      >
        <Input
          id="register-phone"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          placeholder={t.auth.phonePlaceholder}
          aria-invalid={errors.phoneNumber ? 'true' : 'false'}
          aria-describedby={errors.phoneNumber ? 'register-phone-error' : undefined}
          {...register('phoneNumber')}
          className={AUTH_INPUT_CLASS}
        />
      </AuthField>

      <AuthField
        id="register-email"
        label={t.auth.emailOptionalLabel}
        icon={<Mail />}
        error={errors.email?.message}
      >
        <Input
          id="register-email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder={t.auth.emailPlaceholder}
          aria-invalid={errors.email ? 'true' : 'false'}
          aria-describedby={errors.email ? 'register-email-error' : undefined}
          {...register('email')}
          className={AUTH_INPUT_CLASS}
        />
      </AuthField>

      <div className="grid gap-5 sm:grid-cols-2">
        <AuthField
          id="register-password"
          label={t.auth.passwordLabel}
          icon={<Lock />}
          error={errors.password?.message}
          footer={
            passwordValue ? (
              <div className="space-y-1.5 pt-0.5" aria-live="polite">
                <div className="flex gap-1.5" aria-hidden="true">
                  {STRENGTH_BAR_CLASSES.map((barClass, index) => (
                    <span
                      key={barClass}
                      className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                        index < passwordStrength ? barClass : 'bg-muted'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-[13px] font-medium text-muted-foreground">
                  {t.auth.passwordStrengthLabel}:{' '}
                  <span className="font-bold text-foreground">
                    {strengthLabels[Math.max(0, passwordStrength - 1)]}
                  </span>
                </p>
              </div>
            ) : undefined
          }
        >
          <PasswordInput
            id="register-password"
            autoComplete="new-password"
            placeholder={t.auth.passwordPlaceholder}
            aria-invalid={errors.password ? 'true' : 'false'}
            aria-describedby={errors.password ? 'register-password-error' : undefined}
            showPassword={showPassword}
            onTogglePassword={() => setShowPassword((value) => !value)}
            {...register('password')}
            className={AUTH_INPUT_CLASS_COMPACT}
          />
        </AuthField>

        <AuthField
          id="register-confirm-password"
          label={t.auth.confirmPasswordLabel}
          icon={<Lock />}
          error={errors.confirmPassword?.message}
        >
          <PasswordInput
            id="register-confirm-password"
            autoComplete="new-password"
            placeholder={t.auth.passwordPlaceholder}
            aria-invalid={errors.confirmPassword ? 'true' : 'false'}
            aria-describedby={errors.confirmPassword ? 'register-confirm-password-error' : undefined}
            showPassword={showConfirmPassword}
            onTogglePassword={() => setShowConfirmPassword((value) => !value)}
            {...register('confirmPassword')}
            className={AUTH_INPUT_CLASS_COMPACT}
          />
        </AuthField>
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={isSubmitting}
        className="h-[54px] w-full rounded-xl bg-gradient-to-r from-primary to-[#127a4a] text-base font-bold shadow-lg shadow-primary/30 transition-all duration-200 hover:shadow-xl hover:shadow-primary/40 hover:brightness-105 active:scale-[0.99]"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            {t.auth.registering}
          </>
        ) : (
          <>
            {t.auth.registerButton}
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </>
        )}
      </Button>
    </form>
  );
}
