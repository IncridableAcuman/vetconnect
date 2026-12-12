import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  createLivestock,
  livestockQueryKeys,
  updateLivestock,
  type LivestockInput,
  type LivestockOwner,
  LIVESTOCK_TYPES,
  LIVESTOCK_TYPE_LABELS,
  LIVESTOCK_GENDERS,
  LIVESTOCK_GENDER_LABELS,
} from '@/entities/livestock';
import { fetchDistricts, fetchRegions, locationQueryKeys } from '@/entities/location';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';
import { emptyLivestockValues, livestockSchema, numberInputValue, type LivestockFormInput, type LivestockFormValues } from '../model/livestockSchema';

interface LivestockFormProps {
  mode: 'create' | 'edit';
  existing?: LivestockOwner | null;
  onSaved?: (listing: LivestockOwner) => void;
  onCancel?: () => void;
}

function toInput(v: LivestockFormValues): LivestockInput {
  return {
    title: v.title,
    description: v.description,
    livestockType: v.livestockType,
    breed: v.breed?.trim() ? v.breed : undefined,
    gender: v.gender,
    ageInMonths: v.ageInMonths === undefined || (v.ageInMonths as unknown) === '' ? undefined : v.ageInMonths,
    weightKg: v.weightKg === undefined || (v.weightKg as unknown) === '' ? undefined : v.weightKg,
    quantity: v.quantity,
    price: v.price,
    currency: 'UZS',
    regionId: v.regionId,
    districtId: v.districtId,
    address: v.address?.trim() ? v.address : undefined,
    contactPhone: v.contactPhone,
  };
}

export function LivestockForm({ mode, existing, onSaved, onCancel }: LivestockFormProps) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);

  const regionsQuery = useQuery({ queryKey: locationQueryKeys.regions, queryFn: fetchRegions });
  const { register, handleSubmit, control, watch, reset, setValue, formState: { errors } } = useForm<LivestockFormInput, unknown, LivestockFormValues>({
    resolver: zodResolver(livestockSchema),
    defaultValues: emptyLivestockValues,
  });
  const regionId = watch('regionId');
  const districtsQuery = useQuery({
    queryKey: locationQueryKeys.districts(regionId),
    queryFn: () => fetchDistricts(regionId),
    enabled: Boolean(regionId),
  });

  useEffect(() => {
    if (existing) {
      reset({
        title: existing.title, description: existing.description, livestockType: existing.livestockType,
        breed: existing.breed ?? '', gender: existing.gender, ageInMonths: existing.ageInMonths ?? undefined,
        weightKg: existing.weightKg ?? undefined, quantity: existing.quantity, price: existing.price,
        currency: 'UZS', regionId: existing.regionId, districtId: existing.districtId,
        address: existing.address ?? '', contactPhone: existing.contactPhone,
      });
    }
  }, [existing, reset]);

  const mutation = useMutation({
    mutationFn: (values: LivestockFormValues) =>
      mode === 'create' ? createLivestock(toInput(values)) : updateLivestock(existing!.id, toInput(values)),
    onSuccess: async (listing) => {
      await queryClient.invalidateQueries({ queryKey: livestockQueryKeys.myListings });
      await queryClient.invalidateQueries({ queryKey: livestockQueryKeys.all });
      onSaved?.(listing);
    },
    onError: (error) => setFormError(error instanceof ApiClientError ? error.message : 'E\'lonni saqlashda xatolik yuz berdi.'),
  });

  const onSubmit = handleSubmit((values) => { setFormError(null); mutation.mutate(values); });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError ? <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{formError}</p> : null}

      <Field label="Sarlavha" htmlFor="title" error={errors.title?.message}>
        <Input id="title" aria-invalid={!!errors.title} {...register('title')} />
      </Field>

      <Field label="Tavsif" htmlFor="description" error={errors.description?.message}>
        <Textarea id="description" aria-invalid={!!errors.description} {...register('description')} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Chorva turi" htmlFor="livestockType" error={errors.livestockType?.message}>
          <Controller name="livestockType" control={control} render={({ field }) => (
            <select id="livestockType" className={selectClassName} value={field.value} onChange={field.onChange} onBlur={field.onBlur}>
              {LIVESTOCK_TYPES.map((t) => <option key={t} value={t}>{LIVESTOCK_TYPE_LABELS[t]}</option>)}
            </select>
          )} />
        </Field>
        <Field label="Turkum" htmlFor="breed" error={errors.breed?.message}>
          <Input id="breed" {...register('breed')} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Jins" htmlFor="gender" error={errors.gender?.message}>
          <Controller name="gender" control={control} render={({ field }) => (
            <select id="gender" className={selectClassName} value={field.value} onChange={field.onChange} onBlur={field.onBlur}>
              {LIVESTOCK_GENDERS.map((g) => <option key={g} value={g}>{LIVESTOCK_GENDER_LABELS[g]}</option>)}
            </select>
          )} />
        </Field>
        <Field label="Yosh (oyda)" htmlFor="ageInMonths" error={errors.ageInMonths?.message}>
          <Input id="ageInMonths" type="number" min={0} {...register('ageInMonths', { setValueAs: numberInputValue })} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Vazn (kg)" htmlFor="weightKg" error={errors.weightKg?.message}>
          <Input id="weightKg" type="number" min={0} step="0.01" {...register('weightKg', { setValueAs: numberInputValue })} />
        </Field>
        <Field label="Soni" htmlFor="quantity" error={errors.quantity?.message}>
          <Input id="quantity" type="number" min={1} {...register('quantity', { setValueAs: numberInputValue })} />
        </Field>
        <Field label="Narx (UZS)" htmlFor="price" error={errors.price?.message}>
          <Input id="price" type="number" min={0} step="0.01" {...register('price', { setValueAs: numberInputValue })} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Viloyat" htmlFor="regionId" error={errors.regionId?.message}>
          <Controller name="regionId" control={control} render={({ field }) => (
            <select id="regionId" className={selectClassName} value={field.value} onChange={(event) => { field.onChange(event); setValue('districtId', ''); }} onBlur={field.onBlur}>
              <option value="">Tanlang…</option>
              {(regionsQuery.data ?? []).map((r) => <option key={r.id} value={r.id}>{r.nameUz}</option>)}
            </select>
          )} />
        </Field>
        <Field label="Tuman" htmlFor="districtId" error={errors.districtId?.message}>
          <Controller name="districtId" control={control} render={({ field }) => (
            <select id="districtId" className={selectClassName} value={field.value} onChange={field.onChange} onBlur={field.onBlur} disabled={!regionId || districtsQuery.isLoading}>
              <option value="">Tanlang…</option>
              {(districtsQuery.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.nameUz}</option>)}
            </select>
          )} />
        </Field>
      </div>

      <Field label="Manzil / joylashuv" htmlFor="address" error={errors.address?.message}>
        <Input id="address" {...register('address')} />
      </Field>
      <Field label="Telefon" htmlFor="contactPhone" error={errors.contactPhone?.message}>
        <Input id="contactPhone" placeholder="+998901234567" {...register('contactPhone')} />
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Saqlanmoqda…' : mode === 'create' ? 'E\'lon yaratish' : 'Saqlash'}</Button>
        {onCancel ? <Button type="button" variant="outline" onClick={onCancel} disabled={mutation.isPending}>Bekor qilish</Button> : null}
      </div>
    </form>
  );
}

const selectClassName = 'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

function Field({ label, htmlFor, error, children }: { label: string; htmlFor: string; error?: string; children: ReactNode }) {
  return <div className="space-y-1.5"><Label htmlFor={htmlFor}>{label}</Label>{children}{error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}</div>;
}
