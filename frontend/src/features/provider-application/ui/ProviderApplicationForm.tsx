import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  providerApplicationQueryKeys,
  submitProviderApplication,
} from '@/entities/provider-application/api';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';
import {
  providerApplicationSchema,
  type ProviderApplicationFormValues,
} from '../model/providerApplicationSchema';

export function ProviderApplicationForm() {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProviderApplicationFormValues>({
    resolver: zodResolver(providerApplicationSchema),
    defaultValues: { applicationNote: '' },
  });

  const mutation = useMutation({
    mutationFn: (values: ProviderApplicationFormValues) =>
      submitProviderApplication(values.applicationNote ?? ''),
    onSuccess: async () => {
      reset({ applicationNote: '' });
      await queryClient.invalidateQueries({
        queryKey: providerApplicationQueryKeys.mine,
      });
    },
    onError: (error) => {
      setFormError(
        error instanceof ApiClientError
          ? error.message
          : 'Arizani yuborishda xatolik yuz berdi.',
      );
    },
  });

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    mutation.mutate(values);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {formError}
        </p>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="provider-application-note">Ariza izohi</Label>
        <Textarea
          id="provider-application-note"
          placeholder="Mutaxassisligingiz, tajribangiz yoki dorixona manzilingiz haqida ma’lumot bering."
          aria-invalid={errors.applicationNote ? 'true' : 'false'}
          {...register('applicationNote')}
        />
        {errors.applicationNote ? (
          <p role="alert" className="text-sm text-destructive">
            {errors.applicationNote.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending ? 'Yuborilmoqda…' : 'Arizani yuborish'}
      </Button>
    </form>
  );
}
