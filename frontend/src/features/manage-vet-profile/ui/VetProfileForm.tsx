import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  createMyVeterinaryProfile,
  updateMyVeterinaryProfile,
  veterinarianQueryKeys,
  type VeterinaryProfile,
  type VeterinaryProfileInput,
} from '@/entities/veterinarian';
import { fetchDistricts, fetchRegions, locationQueryKeys } from '@/entities/location';
import { ApiClientError } from '@/shared/api/apiClient';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';
import {
  emptyVetProfileValues,
  vetProfileSchema,
  type VetProfileFormValues,
} from '../model/vetProfileSchema';

const SPECIALIZATIONS = [
  'Cattle',
  'Small ruminants',
  'Poultry',
  'Equine',
  'Surgery',
  'Reproduction',
  'General practice',
  'Pets',
] as const;

interface VetProfileFormProps {
  mode: 'create' | 'edit';
  existing?: VeterinaryProfile | null;
  onSaved?: (profile: VeterinaryProfile) => void;
}

function toInput(values: VetProfileFormValues): VeterinaryProfileInput {
  return {
    firstName: values.firstName,
    lastName: values.lastName,
    professionalTitle: values.professionalTitle,
    specialization: values.specialization,
    experienceYears: values.experienceYears,
    education: values.education?.trim() ? values.education : undefined,
    description: values.description?.trim() ? values.description : undefined,
    phone: values.phone,
    regionId: values.regionId,
    districtId: values.districtId,
    address: values.address,
  };
}

export function VetProfileForm({ mode, existing, onSaved }: VetProfileFormProps) {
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
  } = useForm<VetProfileFormValues>({
    resolver: zodResolver(vetProfileSchema),
    defaultValues: emptyVetProfileValues,
  });

  const regionId = watch('regionId');

  const districtsQuery = useQuery({
    queryKey: locationQueryKeys.districts(regionId),
    queryFn: () => fetchDistricts(regionId),
    enabled: Boolean(regionId),
  });

  // Reset district when region changes (district must belong to region).
  useEffect(() => {
    setValue('districtId', '');
  }, [regionId, setValue]);

  useEffect(() => {
    if (existing) {
      reset({
        firstName: existing.firstName,
        lastName: existing.lastName,
        professionalTitle: existing.professionalTitle,
        specialization: existing.specialization,
        experienceYears: existing.experienceYears,
        education: existing.education ?? '',
        description: existing.description ?? '',
        phone: existing.phone,
        regionId: existing.regionId,
        districtId: existing.districtId,
        address: existing.address,
      });
    }
  }, [existing, reset]);

  const mutation = useMutation({
    mutationFn: (values: VetProfileFormValues) =>
      mode === 'create'
        ? createMyVeterinaryProfile(toInput(values))
        : updateMyVeterinaryProfile(toInput(values)),
    onSuccess: async (profile) => {
      await queryClient.invalidateQueries({ queryKey: veterinarianQueryKeys.myProfile });
      await queryClient.invalidateQueries({ queryKey: veterinarianQueryKeys.all });
      onSaved?.(profile);
    },
    onError: (error) => {
      if (error instanceof ApiClientError) {
        setFormError(error.message);
      } else {
        setFormError('Profilni saqlashda xatolik yuz berdi.');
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
        <Field label="Ism" htmlFor="firstName" error={errors.firstName?.message}>
          <Input id="firstName" aria-invalid={!!errors.firstName} {...register('firstName')} />
        </Field>
        <Field label="Familiya" htmlFor="lastName" error={errors.lastName?.message}>
          <Input id="lastName" aria-invalid={!!errors.lastName} {...register('lastName')} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kasbiy unvon" htmlFor="professionalTitle" error={errors.professionalTitle?.message}>
          <Input
            id="professionalTitle"
            placeholder="Dr. vet. med."
            aria-invalid={!!errors.professionalTitle}
            {...register('professionalTitle')}
          />
        </Field>
        <Field label="Mutaxassislik" htmlFor="specialization" error={errors.specialization?.message}>
          <Controller
            name="specialization"
            control={control}
            render={({ field }) => (
              <select
                id="specialization"
                className={selectClassName}
                aria-invalid={!!errors.specialization}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
              >
                <option value="">Tanlang…</option>
                {SPECIALIZATIONS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
                {field.value && !SPECIALIZATIONS.includes(field.value as (typeof SPECIALIZATIONS)[number]) ? (
                  <option value={field.value}>{field.value}</option>
                ) : null}
              </select>
            )}
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tajriba (yil)" htmlFor="experienceYears" error={errors.experienceYears?.message}>
          <Input
            id="experienceYears"
            type="number"
            min={0}
            max={80}
            aria-invalid={!!errors.experienceYears}
            {...register('experienceYears', { valueAsNumber: true })}
          />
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

      <Field label="Ma'lumotnoma (ta'lim)" htmlFor="education" error={errors.education?.message}>
        <Textarea id="education" aria-invalid={!!errors.education} {...register('education')} />
      </Field>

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

      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending ? 'Saqlanmoqda…' : mode === 'create' ? 'Profil yaratish' : 'Saqlash'}
      </Button>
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
