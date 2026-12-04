import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  createMyPharmacyBranch,
  pharmacyQueryKeys,
  updateMyPharmacyBranch,
  type PharmacyBranch,
  type PharmacyBranchInput,
} from '@/entities/pharmacy';
import { fetchDistricts, fetchRegions, locationQueryKeys } from '@/entities/location';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';
import {
  emptyPharmacyBranchValues,
  pharmacyBranchSchema,
  type PharmacyBranchFormValues,
} from '../model/pharmacyBranchSchema';

interface PharmacyBranchFormProps {
  mode: 'create' | 'edit';
  existing?: PharmacyBranch | null;
  onSaved?: (branch: PharmacyBranch) => void;
  onCancel?: () => void;
}

function toInput(values: PharmacyBranchFormValues): PharmacyBranchInput {
  return {
    name: values.name,
    description: values.description?.trim() ? values.description : undefined,
    phone: values.phone,
    regionId: values.regionId,
    districtId: values.districtId,
    address: values.address,
    workingHours: values.workingHours,
  };
}

export function PharmacyBranchForm({ mode, existing, onSaved, onCancel }: PharmacyBranchFormProps) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);

  const regionsQuery = useQuery({
    queryKey: locationQueryKeys.regions,
    queryFn: fetchRegions,
  });

  const {
    register,
    handleSubmit,
    control,
    watch,
    reset,
    setValue,
    formState: { errors },
  } = useForm<PharmacyBranchFormValues>({
    resolver: zodResolver(pharmacyBranchSchema),
    defaultValues: emptyPharmacyBranchValues,
  });

  const regionId = watch('regionId');
  const previousRegionId = useRef(existing?.regionId ?? '');

  const districtsQuery = useQuery({
    queryKey: locationQueryKeys.districts(regionId),
    queryFn: () => fetchDistricts(regionId),
    enabled: Boolean(regionId),
  });

  // Reset district only when the user changes an already-selected region, so a
  // prefilled edit form keeps its district after the initial reset() call.
  useEffect(() => {
    if (previousRegionId.current && previousRegionId.current !== regionId) {
      setValue('districtId', '');
    }
    previousRegionId.current = regionId;
  }, [regionId, setValue]);

  useEffect(() => {
    if (existing) {
      reset({
        name: existing.name,
        description: existing.description ?? '',
        phone: existing.phone,
        regionId: existing.regionId,
        districtId: existing.districtId,
        address: existing.address,
        workingHours: existing.workingHours,
      });
    }
  }, [existing, reset]);

  const mutation = useMutation({
    mutationFn: (values: PharmacyBranchFormValues) =>
      mode === 'create'
        ? createMyPharmacyBranch(toInput(values))
        : updateMyPharmacyBranch(existing!.id, toInput(values)),
    onSuccess: async (branch) => {
      await queryClient.invalidateQueries({ queryKey: pharmacyQueryKeys.myBranches });
      await queryClient.invalidateQueries({ queryKey: pharmacyQueryKeys.all });
      onSaved?.(branch);
    },
    onError: (error) => {
      if (error instanceof ApiClientError) {
        setFormError(error.message);
      } else {
        setFormError('Dorixonani saqlashda xatolik yuz berdi.');
      }
    },
  });

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    mutation.mutate(values);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError ? (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Dorixona nomi" htmlFor="name" error={errors.name?.message}>
          <Input id="name" aria-invalid={!!errors.name} {...register('name')} />
        </Field>
        <Field label="Telefon" htmlFor="phone" error={errors.phone?.message}>
          <Input
            id="phone"
            placeholder="+998901234567"
            aria-invalid={!!errors.phone}
            {...register('phone')}
          />
        </Field>
      </div>

      <Field label="Tavsif" htmlFor="description" error={errors.description?.message}>
        <Textarea id="description" aria-invalid={!!errors.description} {...register('description')} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Viloyat" htmlFor="regionId" error={errors.regionId?.message}>
          <Controller
            name="regionId"
            control={control}
            render={({ field }) => (
              <select
                id="regionId"
                className={selectClassName}
                aria-invalid={!!errors.regionId}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
              >
                <option value="">Tanlang…</option>
                {(regionsQuery.data ?? []).map((region) => (
                  <option key={region.id} value={region.id}>{region.nameUz}</option>
                ))}
              </select>
            )}
          />
        </Field>
        <Field label="Tuman" htmlFor="districtId" error={errors.districtId?.message}>
          <Controller
            name="districtId"
            control={control}
            render={({ field }) => (
              <select
                id="districtId"
                className={selectClassName}
                aria-invalid={!!errors.districtId}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                disabled={!regionId || districtsQuery.isLoading}
              >
                <option value="">Tanlang…</option>
                {(districtsQuery.data ?? []).map((district) => (
                  <option key={district.id} value={district.id}>{district.nameUz}</option>
                ))}
              </select>
            )}
          />
        </Field>
      </div>

      <Field label="Manzil" htmlFor="address" error={errors.address?.message}>
        <Input id="address" aria-invalid={!!errors.address} {...register('address')} />
      </Field>

      <Field label="Ish vaqti" htmlFor="workingHours" error={errors.workingHours?.message}>
        <Input
          id="workingHours"
          placeholder="09:00-21:00"
          aria-invalid={!!errors.workingHours}
          {...register('workingHours')}
        />
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saqlanmoqda…' : mode === 'create' ? 'Filial yaratish' : 'Saqlash'}
        </Button>
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel} disabled={mutation.isPending}>
            Bekor qilish
          </Button>
        ) : null}
      </div>
    </form>
  );
}

const selectClassName =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <p role="alert" className="text-sm text-destructive">{error}</p>
      ) : null}
    </div>
  );
}
