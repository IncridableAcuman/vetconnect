import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, type UseFormRegisterReturn } from 'react-hook-form';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { changePassword } from '@/entities/user/api';
import { ApiClientError } from '@/shared/api/apiClient';
import { useI18n } from '@/shared/i18n';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { PasswordInput } from '@/features/auth-shared/ui/PasswordInput';
import {
  changePasswordSchema,
  type ChangePasswordValues,
} from '../model/passwordSchemas';

const INPUT_CLASS =
  'h-11 rounded-xl border-input/70 bg-white pr-12 text-sm focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15 focus-visible:ring-offset-0 aria-[invalid=true]:border-destructive';

/**
 * Authenticated password change inside the security settings panel. It posts
 * only to `/users/me/password`; no account identifier is ever sent.
 */
export function ChangePasswordForm() {
  const { t } = useI18n();
  const copy = t.settings.security;
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [visible, setVisible] = useState({
    currentPassword: false,
    newPassword: false,
    confirmPassword: false,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setSuccess(false);
    try {
      await changePassword(values);
      reset();
      setSuccess(true);
    } catch (error) {
      setFormError(
        error instanceof ApiClientError
          ? error.message
          : 'Parolni o‘zgartirishda xatolik yuz berdi. Qayta urinib ko‘ring.',
      );
    }
  });

  const toggle = (field: keyof typeof visible) =>
    setVisible((state) => ({ ...state, [field]: !state[field] }));

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/5 px-3.5 py-3 text-[12.5px] font-medium text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      ) : null}

      {success ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-3 text-[12.5px] font-medium text-primary"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{copy.passwordSuccess}</span>
        </div>
      ) : null}

      <PasswordField
        id="change-current-password"
        label={copy.passwordCurrentLabel}
        error={errors.currentPassword?.message}
        showPassword={visible.currentPassword}
        onTogglePassword={() => toggle('currentPassword')}
        autoComplete="current-password"
        registration={register('currentPassword')}
      />
      <PasswordField
        id="change-new-password"
        label={copy.passwordNewLabel}
        error={errors.newPassword?.message}
        showPassword={visible.newPassword}
        onTogglePassword={() => toggle('newPassword')}
        autoComplete="new-password"
        registration={register('newPassword')}
      />
      <PasswordField
        id="change-confirm-password"
        label={copy.passwordConfirmLabel}
        error={errors.confirmPassword?.message}
        showPassword={visible.confirmPassword}
        onTogglePassword={() => toggle('confirmPassword')}
        autoComplete="new-password"
        registration={register('confirmPassword')}
      />

      <p className="text-[11.5px] leading-relaxed text-muted-foreground">
        {copy.passwordHint}
      </p>

      <Button
        type="submit"
        disabled={isSubmitting}
        className="h-10 rounded-full px-5 text-[12.5px] font-semibold"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {copy.passwordSaving}
          </>
        ) : (
          copy.passwordSubmit
        )}
      </Button>
    </form>
  );
}

interface PasswordFieldProps {
  id: string;
  label: string;
  error?: string;
  showPassword: boolean;
  onTogglePassword: () => void;
  autoComplete: string;
  registration: UseFormRegisterReturn;
}

function PasswordField({
  id,
  label,
  error,
  showPassword,
  onTogglePassword,
  autoComplete,
  registration,
}: PasswordFieldProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-[12.5px] font-semibold text-foreground">
        {label}
      </Label>
      <div className="relative">
        <PasswordInput
          id={id}
          autoComplete={autoComplete}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? `${id}-error` : undefined}
          className={INPUT_CLASS}
          showPassword={showPassword}
          onTogglePassword={onTogglePassword}
          {...registration}
        />
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[11.5px] font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
