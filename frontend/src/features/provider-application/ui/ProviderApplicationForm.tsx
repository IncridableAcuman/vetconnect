import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { Loader2, Pencil, Send } from 'lucide-react';
import {
  providerApplicationQueryKeys,
  submitProviderApplication,
} from '@/entities/provider-application/api';
import { displayName, hasRole, type UserProfile } from '@/entities/user/model';
import { ApiClientError } from '@/shared/api/apiClient';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';
import {
  providerApplicationSchema,
  type ProviderApplicationFormValues,
} from '../model/providerApplicationSchema';

const APPLICATION_NOTE_MAX_LENGTH = 2000;

const PROFESSIONAL_GUIDANCE: readonly string[] = [
  'Mutaxassislik va soha',
  'Ish tajribasi',
  'Faoliyat turi: veterinar yoki dorixona',
  'Tashkilot yoki dorixona manzili',
];

interface ProviderApplicationFormProps {
  /** Authenticated applicant; the summary below is read-only by design. */
  user: UserProfile;
  /** Called once the backend accepts the application (page shows feedback). */
  onSubmitted?: () => void;
}

function applicantRoleLabel(user: UserProfile): string {
  if (hasRole(user, 'ADMIN')) {
    return 'Administrator';
  }
  if (hasRole(user, 'PROVIDER')) {
    return 'Provayder';
  }
  return 'Foydalanuvchi';
}

export function ProviderApplicationForm({ user, onSubmitted }: ProviderApplicationFormProps) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors },
  } = useForm<ProviderApplicationFormValues>({
    resolver: zodResolver(providerApplicationSchema),
    defaultValues: { applicationNote: '' },
  });

  const note = watch('applicationNote') ?? '';
  const isOverLimit = note.length > APPLICATION_NOTE_MAX_LENGTH;

  const mutation = useMutation({
    mutationFn: (values: ProviderApplicationFormValues) =>
      submitProviderApplication(values.applicationNote ?? ''),
    onSuccess: async () => {
      reset({ applicationNote: '' });
      onSubmitted?.();
      await queryClient.invalidateQueries({
        queryKey: providerApplicationQueryKeys.mine,
      });
    },
    onError: (error) => {
      if (error instanceof ApiClientError) {
        const fieldError = error.fieldErrors.find(
          (detail) => detail.field === 'applicationNote',
        );
        if (fieldError) {
          setError('applicationNote', { type: 'server', message: fieldError.message });
          return;
        }
        setFormError(error.message);
        return;
      }
      setFormError('Arizani yuborishda xatolik yuz berdi.');
    },
  });

  const onSubmit = handleSubmit((values) => {
    // A request is already in flight: never queue a duplicate submission.
    if (mutation.isPending) {
      return;
    }
    setFormError(null);
    mutation.mutate(values);
  });

  const applicantFacts: readonly { label: string; value: string }[] = [
    { label: 'Ismi', value: displayName(user) },
    { label: 'Telefon', value: user.phoneNumber },
    {
      label: 'Elektron pochta',
      value: user.email ?? 'Ko‘rsatilmagan',
    },
    { label: 'Joriy rol', value: applicantRoleLabel(user) },
  ];

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {formError ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {formError}
        </p>
      ) : null}

      {/* The backend accepts only `applicationNote`; everything else about the
          applicant already exists on the authenticated account. */}
      <section aria-labelledby="provider-applicant-info-heading">
        <h3
          id="provider-applicant-info-heading"
          className="text-[13.5px] font-bold tracking-tight text-ink"
        >
          Ariza beruvchi ma’lumotlari
        </h3>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
          Quyidagi ma’lumotlar akkauntingizdan avtomatik olinadi va ariza bilan
          birga administratorga yuboriladi.
        </p>

        <dl className="mt-3 grid gap-x-6 gap-y-3 rounded-xl border border-line bg-subtle/70 p-4 sm:grid-cols-2 sm:p-5">
          {applicantFacts.map((fact) => (
            <div key={fact.label} className="min-w-0">
              <dt className="text-[11.5px] font-medium text-muted-foreground">
                {fact.label}
              </dt>
              <dd className="mt-0.5 break-words text-[13.5px] font-semibold text-ink">
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>

        <Link
          to="/profile/edit"
          className="mt-3 inline-flex items-center gap-1.5 rounded text-[12.5px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          Profil ma’lumotlarini tahrirlash
        </Link>
      </section>

      <section aria-labelledby="provider-professional-info-heading">
        <h3
          id="provider-professional-info-heading"
          className="text-[13.5px] font-bold tracking-tight text-ink"
        >
          Kasbiy ma’lumotlar
        </h3>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
          Ariza shaklida alohida maydonlar yo‘q — kasbiy ma’lumotingizni
          quyidagi izohda bayon qiling. Izohda quyidagilarni yozish tavsiya
          etiladi:
        </p>

        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {PROFESSIONAL_GUIDANCE.map((item) => (
            <li
              key={item}
              className="rounded-lg bg-mint/70 px-3 py-2 text-[12.5px] font-medium text-[#33463a]"
            >
              {item}
            </li>
          ))}
        </ul>

        <div className="mt-4 space-y-1.5">
          <Label htmlFor="provider-application-note">
            Ariza izohi{' '}
            <span className="font-normal text-muted-foreground">(ixtiyoriy)</span>
          </Label>
          <Textarea
            id="provider-application-note"
            rows={6}
            placeholder="Mutaxassisligingiz, tajribangiz yoki dorixona manzilingiz haqida ma’lumot bering."
            aria-invalid={errors.applicationNote ? 'true' : 'false'}
            aria-describedby={
              errors.applicationNote
                ? 'provider-application-note-hint provider-application-note-count provider-application-note-error'
                : 'provider-application-note-hint provider-application-note-count'
            }
            disabled={mutation.isPending}
            className="min-h-[150px] resize-y"
            {...register('applicationNote')}
          />
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <p
              id="provider-application-note-hint"
              className="text-[12px] leading-relaxed text-muted-foreground"
            >
              Maksimal {APPLICATION_NOTE_MAX_LENGTH} belgi. Bo‘sh izoh bilan ham
              ariza yuborish mumkin.
            </p>
            <p
              id="provider-application-note-count"
              className={cn(
                'shrink-0 text-[12px] font-medium tabular-nums text-muted-foreground',
                isOverLimit && 'font-semibold text-danger',
              )}
            >
              {note.length}/{APPLICATION_NOTE_MAX_LENGTH}
            </p>
          </div>
          {errors.applicationNote ? (
            <p
              id="provider-application-note-error"
              role="alert"
              className="text-sm text-danger"
            >
              {errors.applicationNote.message}
            </p>
          ) : null}
        </div>
      </section>

      <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center">
        <Button
          type="submit"
          disabled={mutation.isPending}
          aria-busy={mutation.isPending}
          className="h-11 w-full rounded-full px-6 text-[13.5px] font-semibold sm:w-auto"
        >
          {mutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-4 w-4" aria-hidden="true" />
          )}
          {mutation.isPending ? 'Yuborilmoqda…' : 'Arizani yuborish'}
        </Button>
        <p className="text-center text-[12px] leading-relaxed text-muted-foreground sm:text-left">
          Bir vaqtning o‘zida faqat bitta faol ariza ko‘rib chiqilishi mumkin.
        </p>
      </div>
    </form>
  );
}
