import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Clock3,
  FileText,
  ImagePlus,
  Loader2,
  MapPin,
  PawPrint,
  Phone,
  ShieldCheck,
  Sparkles,
  Tag,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import {
  createLivestock,
  fetchMyLivestockDetail,
  livestockQueryKeys,
  LIVESTOCK_GENDERS,
  LIVESTOCK_GENDER_LABELS,
  LIVESTOCK_TYPES,
  LIVESTOCK_TYPE_LABELS,
  type LivestockInput,
  type LivestockOwner,
} from '@/entities/livestock';
import { fetchDistricts, fetchRegions, locationQueryKeys } from '@/entities/location';
import { ApiClientError } from '@/shared/api/apiClient';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';
import {
  emptyLivestockValues,
  livestockSchema,
  numberInputValue,
  type LivestockFormValues,
} from '../model/livestockSchema';
import { LivestockDraftPreview } from './LivestockDraftPreview';
import { LivestockFormSection } from './LivestockFormSection';
import { LivestockPhotoManager } from './LivestockPhotoManager';

interface LivestockCreateWorkspaceProps {
  onCancel: () => void;
  onCreated: (listing: LivestockOwner) => void;
}

type CreateStep = 'form' | 'photos';

const TIPS = [
  'Aniq va tushunarli sarlavha yozing.',
  'Chorva haqida batafsil ma’lumot bering.',
  'Haqiqiy va sifatli rasmlardan foydalaning.',
  'Narxni to‘g‘ri kiriting.',
  'Joylashuvni aniq belgilang.',
] as const;

const priceFormatter = new Intl.NumberFormat('uz-UZ');

function toInput(values: LivestockFormValues): LivestockInput {
  return {
    title: values.title.trim(),
    description: values.description.trim(),
    livestockType: values.livestockType,
    breed: values.breed?.trim() ? values.breed.trim() : undefined,
    gender: values.gender,
    ageInMonths: values.ageInMonths,
    weightKg: values.weightKg,
    quantity: values.quantity,
    price: values.price,
    currency: 'UZS',
    regionId: values.regionId,
    districtId: values.districtId,
    address: values.address?.trim() ? values.address.trim() : undefined,
    contactPhone: values.contactPhone.trim(),
  };
}

/**
 * Full-width listing creation workspace: sectioned form, draft preview,
 * honest moderation guidance, then a real photo-upload step after the listing
 * exists (the backend only accepts photos for a persisted listing).
 */
export function LivestockCreateWorkspace({ onCancel, onCreated }: LivestockCreateWorkspaceProps) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [step, setStep] = useState<CreateStep>('form');
  const [created, setCreated] = useState<LivestockOwner | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isDirty },
  } = useForm<LivestockFormValues>({
    resolver: zodResolver(livestockSchema),
    mode: 'onBlur',
    defaultValues: { ...emptyLivestockValues, contactPhone: user?.phoneNumber ?? '' },
  });

  const values = watch();
  const regionId = watch('regionId');
  const districtId = watch('districtId');
  const title = watch('title') ?? '';
  const description = watch('description') ?? '';

  const regionsQuery = useQuery({ queryKey: locationQueryKeys.regions, queryFn: fetchRegions });
  const districtsQuery = useQuery({
    queryKey: locationQueryKeys.districts(regionId),
    queryFn: () => fetchDistricts(regionId),
    enabled: Boolean(regionId),
  });

  // A district from a previous region is never a valid combination.
  useEffect(() => {
    if (!regionId) return;
    setValue('districtId', '');
  }, [regionId, setValue]);

  const regionName = regionsQuery.data?.find((region) => region.id === regionId)?.nameUz;
  const districtName = districtsQuery.data?.find((district) => district.id === districtId)?.nameUz;

  const create = useMutation({
    mutationFn: (formValues: LivestockFormValues) => createLivestock(toInput(formValues)),
    onSuccess: async (listing) => {
      setCreated(listing);
      setStep('photos');
      await queryClient.invalidateQueries({ queryKey: livestockQueryKeys.all });
    },
    onError: (error) => {
      setFormError(error instanceof ApiClientError ? error.message : 'E’lonni saqlashda xatolik yuz berdi.');
      if (error instanceof ApiClientError) {
        for (const detail of error.fieldErrors) {
          if (detail.field in livestockSchema.shape) {
            setError(detail.field as keyof LivestockFormValues, { message: detail.message });
          }
        }
      }
    },
  });

  const createdDetailQuery = useQuery({
    queryKey: livestockQueryKeys.myListing(created?.id ?? ''),
    queryFn: () => fetchMyLivestockDetail(created?.id ?? ''),
    enabled: Boolean(created),
  });

  const onSubmit = handleSubmit((formValues) => {
    if (create.isPending) return;
    setFormError(null);
    create.mutate(formValues);
  });

  const requestCancel = () => {
    if (isDirty && step === 'form') {
      setConfirmCancel(true);
      return;
    }
    onCancel();
  };

  const finishPhotos = () => {
    if (created) onCreated(created);
  };

  const photos = createdDetailQuery.data?.photos ?? created?.photos ?? [];

  if (step === 'photos' && created) {
    return (
      <div className="space-y-5">
        <Breadcrumb onBack={finishPhotos} current="Rasmlar" />
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">Chorva rasmlari</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Sifatli rasmlar e’loningizga ko‘proq e’tibor jalb qiladi.
            </p>
          </div>
          <Button type="button" variant="outline" onClick={finishPhotos} className="h-10 rounded-xl border-line bg-white">
            <ArrowLeft className="mr-2 h-4 w-4" /> E’lonlarimga qaytish
          </Button>
        </header>

        <StepIndicator step={step} />

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_330px] xl:items-start">
          <div className="min-w-0 space-y-5">
            <div role="status" className="flex items-start gap-3 rounded-2xl border border-success/20 bg-success-soft px-4 py-3.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">E’lon muvaffaqiyatli yaratildi</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  “{created.title}” administrator tekshiruvi uchun yuborildi. Endi rasmlarni qo‘shishingiz mumkin.
                </p>
              </div>
            </div>

            <LivestockFormSection
              icon={ImagePlus}
              title="Chorva rasmlari"
              description="JPEG, PNG yoki WebP · har biri 5 MB gacha · jami 5 tagacha."
            >
              <LivestockPhotoManager listingId={created.id} photos={photos} />
            </LivestockFormSection>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3">
              <p className="text-[11.5px] text-muted-foreground">Rasmlarni keyinroq “Tahrirlash” bo‘limidan ham qo‘shish mumkin.</p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" onClick={finishPhotos}>Keyinroq qo‘shaman</Button>
                <Button type="button" onClick={finishPhotos}>Yakunlash</Button>
              </div>
            </div>
          </div>

          <aside className="space-y-4 xl:sticky xl:top-5">
            <SidebarCard icon={Sparkles} title="Rasm bo‘yicha maslahatlar">
              <ul className="space-y-2.5">
                {[
                  'Yaxshi yoritilgan, aniq rasmlardan foydalaning.',
                  'Chorvani turli burchakdan ko‘rsating.',
                  'Birinchi rasmni asosiy qilib tanlang.',
                ].map((tip) => (
                  <li key={tip} className="flex gap-2 text-[12px] leading-relaxed text-muted-foreground">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                    {tip}
                  </li>
                ))}
              </ul>
            </SidebarCard>
            <SidebarCard icon={ShieldCheck} title="E’lon holati">
              <p className="text-[12px] leading-relaxed text-muted-foreground">
                E’lon <span className="font-semibold text-ink">“Kutilmoqda”</span> holatida. Administrator
                tasdiqlagach, rasmlar va e’lon ommaga chiqadi.
              </p>
            </SidebarCard>
          </aside>
        </div>
      </div>
    );
  }

  const priceValid = typeof values.price === 'number' && Number.isFinite(values.price);

  return (
    <div className="space-y-5">
      <Breadcrumb onBack={requestCancel} current="Yangi e’lon" />

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">Yangi chorva e’loni</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Chorvangiz haqida ma’lumot kiriting va xaridorlarga taqdim eting.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={requestCancel} className="h-10 rounded-xl border-line bg-white">
          <ArrowLeft className="mr-2 h-4 w-4" /> Ortga qaytish
        </Button>
      </header>

      <StepIndicator step={step} />

      <form onSubmit={onSubmit} noValidate className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_330px] xl:items-start">
        <div className="min-w-0 space-y-5">
          {formError ? (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {formError}
            </div>
          ) : null}

          <LivestockFormSection
            icon={FileText}
            title="Asosiy ma’lumotlar"
            description="E’loningiz uchun tushunarli sarlavha va tavsif kiriting."
          >
            <Field
              label="Sarlavha"
              htmlFor="title"
              required
              error={errors.title?.message}
              hint={<Counter value={title} max={160} />}
            >
              <Input
                id="title"
                placeholder="Masalan: Sog‘lom Holshteyn sigiri sotiladi"
                aria-invalid={Boolean(errors.title)}
                {...register('title')}
              />
            </Field>

            <Field
              label="Tavsif"
              htmlFor="description"
              required
              error={errors.description?.message}
              hint={<Counter value={description} max={5000} />}
            >
              <Textarea
                id="description"
                rows={6}
                placeholder="Chorvaning yoshi, sog‘lig‘i, xarakteri va boshqa muhim ma’lumotlarini yozing."
                className="min-h-[140px] resize-y"
                aria-invalid={Boolean(errors.description)}
                {...register('description')}
              />
            </Field>
          </LivestockFormSection>

          <LivestockFormSection
            icon={PawPrint}
            title="Chorva haqida"
            description="Sotuvga qo‘yilayotgan chorvaning xususiyatlarini kiriting."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Chorva turi" htmlFor="livestockType" required error={errors.livestockType?.message}>
                <Controller
                  name="livestockType"
                  control={control}
                  render={({ field }) => (
                    <select
                      id="livestockType"
                      className={selectClassName}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      aria-invalid={Boolean(errors.livestockType)}
                    >
                      {LIVESTOCK_TYPES.map((type) => (
                        <option key={type} value={type}>{LIVESTOCK_TYPE_LABELS[type]}</option>
                      ))}
                    </select>
                  )}
                />
              </Field>

              <Field label="Zoti" htmlFor="breed" error={errors.breed?.message}>
                <Input id="breed" placeholder="Masalan: Holshteyn" {...register('breed')} />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Jinsi" htmlFor="gender" required error={errors.gender?.message}>
                <Controller
                  name="gender"
                  control={control}
                  render={({ field }) => (
                    <select
                      id="gender"
                      className={selectClassName}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      aria-invalid={Boolean(errors.gender)}
                    >
                      {LIVESTOCK_GENDERS.map((gender) => (
                        <option key={gender} value={gender}>{LIVESTOCK_GENDER_LABELS[gender]}</option>
                      ))}
                    </select>
                  )}
                />
              </Field>

              <Field label="Yoshi" htmlFor="ageInMonths" error={errors.ageInMonths?.message} hint="oyda">
                <Input
                  id="ageInMonths"
                  type="number"
                  min={0}
                  max={600}
                  step={1}
                  inputMode="numeric"
                  placeholder="Masalan: 24"
                  {...register('ageInMonths', { setValueAs: numberInputValue })}
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Vazni" htmlFor="weightKg" error={errors.weightKg?.message} hint="kg">
                <Input
                  id="weightKg"
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  placeholder="Masalan: 420"
                  {...register('weightKg', { setValueAs: numberInputValue })}
                />
              </Field>

              <Field label="Soni" htmlFor="quantity" required error={errors.quantity?.message} hint="dona">
                <Input
                  id="quantity"
                  type="number"
                  min={1}
                  max={10000}
                  step={1}
                  inputMode="numeric"
                  placeholder="Masalan: 1"
                  aria-invalid={Boolean(errors.quantity)}
                  {...register('quantity', { setValueAs: numberInputValue })}
                />
              </Field>
            </div>
          </LivestockFormSection>

          <LivestockFormSection
            icon={Tag}
            title="Narx va savdo"
            description="Chorvangizning sotuv narxini belgilang."
          >
            <Field
              label="Narx"
              htmlFor="price"
              required
              error={errors.price?.message}
              hint={<span className="font-bold">UZS</span>}
            >
              <div className="relative">
                <Input
                  id="price"
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  placeholder="Masalan: 12 000 000"
                  className="h-12 pr-16 text-lg font-bold"
                  aria-invalid={Boolean(errors.price)}
                  {...register('price', { setValueAs: numberInputValue })}
                />
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-bold text-muted-foreground">
                  UZS
                </span>
              </div>
            </Field>
            <p className="text-[11.5px] text-muted-foreground">
              {priceValid
                ? `E’lon narxi: ${priceFormatter.format(values.price as number)} UZS`
                : 'To‘lov tizimi emas - bu faqat e’londa ko‘rinadigan sotuv narxi.'}
            </p>
          </LivestockFormSection>

          <LivestockFormSection
            icon={MapPin}
            title="Joylashuv"
            description="Xaridorlar chorvangiz qayerda joylashganini bilishlari uchun manzilni kiriting."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Viloyat" htmlFor="regionId" required error={errors.regionId?.message}>
                <Controller
                  name="regionId"
                  control={control}
                  render={({ field }) => (
                    <select
                      id="regionId"
                      className={selectClassName}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      disabled={regionsQuery.isLoading}
                      aria-invalid={Boolean(errors.regionId)}
                    >
                      <option value="">{regionsQuery.isLoading ? 'Yuklanmoqda…' : 'Viloyatni tanlang'}</option>
                      {(regionsQuery.data ?? []).map((region) => (
                        <option key={region.id} value={region.id}>{region.nameUz}</option>
                      ))}
                    </select>
                  )}
                />
                {regionsQuery.isError ? (
                  <p role="alert" className="text-[11.5px] text-danger">
                    Viloyatlarni yuklab bo‘lmadi.{' '}
                    <button type="button" className="font-semibold underline" onClick={() => void regionsQuery.refetch()}>
                      Qayta urinish
                    </button>
                  </p>
                ) : null}
              </Field>

              <Field label="Tuman" htmlFor="districtId" required error={errors.districtId?.message}>
                <Controller
                  name="districtId"
                  control={control}
                  render={({ field }) => (
                    <select
                      id="districtId"
                      className={selectClassName}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      disabled={!regionId || districtsQuery.isLoading}
                      aria-invalid={Boolean(errors.districtId)}
                    >
                      <option value="">
                        {!regionId ? 'Avval viloyatni tanlang' : districtsQuery.isLoading ? 'Yuklanmoqda…' : 'Tumani tanlang'}
                      </option>
                      {(districtsQuery.data ?? []).map((district) => (
                        <option key={district.id} value={district.id}>{district.nameUz}</option>
                      ))}
                    </select>
                  )}
                />
                {districtsQuery.isError ? (
                  <p role="alert" className="text-[11.5px] text-danger">
                    Tumanlarni yuklab bo‘lmadi.{' '}
                    <button type="button" className="font-semibold underline" onClick={() => void districtsQuery.refetch()}>
                      Qayta urinish
                    </button>
                  </p>
                ) : null}
              </Field>
            </div>

            <Field label="Manzil / joylashuv" htmlFor="address" error={errors.address?.message}>
              <Input id="address" placeholder="Masalan: Navoiy ko‘chasi, 12-uy" {...register('address')} />
            </Field>
          </LivestockFormSection>

          <LivestockFormSection
            icon={Phone}
            title="Aloqa ma’lumotlari"
            description="Xaridor siz bilan qanday bog‘lanishini belgilang."
          >
            <Field
              label="Telefon raqami"
              htmlFor="contactPhone"
              required
              error={errors.contactPhone?.message}
              hint="xaridorlarga ko‘rinadi"
            >
              <Input
                id="contactPhone"
                type="tel"
                inputMode="tel"
                placeholder="+998 90 123 45 67"
                aria-invalid={Boolean(errors.contactPhone)}
                {...register('contactPhone')}
              />
            </Field>
          </LivestockFormSection>

          <LivestockFormSection
            icon={ImagePlus}
            title="Chorva rasmlari"
            description="Sifatli rasmlar e’loningizga ko‘proq e’tibor jalb qiladi."
          >
            <div className="flex items-start gap-3 rounded-xl border border-dashed border-line bg-subtle px-4 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-primary ring-1 ring-line">
                <ImagePlus className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">Rasmlar keyingi bosqichda yuklanadi</p>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
                  E’lon yaratilgach, JPEG/PNG/WebP formatdagi 5 tagacha rasm (har biri 5 MB gacha) yuklashingiz mumkin.
                </p>
              </div>
            </div>
          </LivestockFormSection>

          <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/95 px-4 py-3 shadow-[0_-1px_2px_rgba(13,43,29,0.04)] backdrop-blur">
            <p className="hidden text-[11.5px] text-muted-foreground sm:block">
              Yuborilgach, e’lon administrator tekshiruviga tushadi.
            </p>
            <div className="flex flex-1 flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={requestCancel} disabled={create.isPending}>
                Bekor qilish
              </Button>
              <Button type="submit" disabled={create.isPending} className="min-w-[180px]">
                {create.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> Yaratilmoqda…
                  </>
                ) : (
                  <>
                    E’lon yaratish <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-5">
          <LivestockDraftPreview values={values} regionName={regionName} districtName={districtName} />
          <SidebarCard icon={Sparkles} title="E’lon bo‘yicha maslahatlar">
            <ul className="space-y-2.5">
              {TIPS.map((tip) => (
                <li key={tip} className="flex gap-2 text-[12px] leading-relaxed text-muted-foreground">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  {tip}
                </li>
              ))}
            </ul>
          </SidebarCard>
          <SidebarCard icon={ShieldCheck} title="E’lon holati">
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Yangi e’lonlar <span className="font-semibold text-ink">“Kutilmoqda”</span> holatida yuboriladi va
              administrator tasdiqlagach ommaga chiqadi.
            </p>
            <p className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-warning">
              <Clock3 className="h-3.5 w-3.5" aria-hidden="true" /> Darhol e’lon qilinishiga kafolat yo‘q
            </p>
          </SidebarCard>
        </aside>
      </form>

      {confirmCancel ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-listing-title"
            className="w-full max-w-md rounded-2xl border border-line bg-white p-5 shadow-xl"
          >
            <h2 id="cancel-listing-title" className="text-lg font-bold text-ink">E’lonni bekor qilasizmi?</h2>
            <p className="mt-1 text-sm text-muted-foreground">Kiritilgan ma’lumotlar saqlanmaydi.</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirmCancel(false)}>Davom etish</Button>
              <Button
                type="button"
                className="bg-danger text-white hover:bg-danger/90"
                onClick={() => { setConfirmCancel(false); onCancel(); }}
              >
                Bekor qilish
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Breadcrumb({ onBack, current }: { onBack: () => void; current: string }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
      <Link to="/profile" className="transition-colors hover:text-primary">Bosh panel</Link>
      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
      <button type="button" onClick={onBack} className="transition-colors hover:text-primary">Mening e’lonlarim</button>
      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="font-semibold text-ink">{current}</span>
    </nav>
  );
}

function StepIndicator({ step }: { step: CreateStep }) {
  const steps = [
    { key: 'form' as const, label: 'Ma’lumotlar' },
    { key: 'photos' as const, label: 'Rasmlar' },
  ];
  const activeIndex = step === 'form' ? 0 : 1;
  return (
    <ol className="flex flex-wrap items-center gap-2" aria-label="Bosqichlar">
      {steps.map((item, index) => {
        const done = index < activeIndex;
        const active = index === activeIndex;
        return (
          <li key={item.key} className="flex items-center gap-2">
            {index > 0 ? <span aria-hidden="true" className="h-px w-6 bg-line" /> : null}
            <span
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] font-semibold',
                active && 'border-primary/20 bg-mint text-primary',
                done && 'border-success/20 bg-success-soft text-success',
                !active && !done && 'border-line bg-white text-muted-foreground',
              )}
              aria-current={active ? 'step' : undefined}
            >
              <span
                className={cn(
                  'flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold',
                  active && 'bg-primary text-primary-foreground',
                  done && 'bg-success text-white',
                  !active && !done && 'bg-subtle text-muted-foreground',
                )}
              >
                {done ? <Check className="h-3 w-3" aria-hidden="true" /> : index + 1}
              </span>
              {item.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function SidebarCard({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Sparkles;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(13,43,29,0.04)]">
      <h3 className="flex items-center gap-2 text-[13px] font-bold text-ink">
        <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
        {title}
      </h3>
      <div className="mt-2.5">{children}</div>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  error,
  required = false,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  required?: boolean;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={htmlFor} className="text-[12.5px] font-semibold text-ink">
          {label}
          {required ? (
            <span className="ml-0.5 text-danger" aria-hidden="true">*</span>
          ) : (
            <span className="ml-1 text-[11px] font-medium text-muted-foreground">(ixtiyoriy)</span>
          )}
        </Label>
        {hint ? <span className="text-[11px] font-medium text-muted-foreground">{hint}</span> : null}
      </div>
      {children}
      {error ? (
        <p role="alert" className="flex items-center gap-1 text-[11.5px] font-medium text-danger">
          <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Counter({ value, max }: { value: string; max: number }) {
  return (
    <span className={cn('tabular-nums', value.length > max && 'text-danger')}>
      {value.length}/{max}
    </span>
  );
}

const selectClassName =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';
