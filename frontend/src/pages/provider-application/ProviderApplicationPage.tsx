import { useQuery } from '@tanstack/react-query';
import { useState, type ComponentType, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  FileText,
  History,
  Info,
  ListChecks,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Store,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import {
  fetchMyProviderApplications,
  providerApplicationQueryKeys,
  type ProviderApplication,
  type ProviderApplicationStatus,
} from '@/entities/provider-application';
import { hasRole } from '@/entities/user/model';
import { ProviderApplicationForm } from '@/features/provider-application/ui/ProviderApplicationForm';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

/**
 * Derived page states. Only the first three come from a stored application;
 * `none` is the absence of any application and `admin` mirrors the backend
 * rule that administrator accounts never submit provider applications.
 */
type ApplicationView = 'approved' | 'pending' | 'rejected' | 'admin' | 'none';

type StatusTone = 'success' | 'warning' | 'danger' | 'neutral';

type DashboardIcon = ComponentType<{ className?: string }>;

const CARD_CLASS =
  'rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(13,43,29,0.04)]';

const STATUS_META: Record<
  ProviderApplicationStatus | 'NONE',
  { label: string; pillClass: string; icon: DashboardIcon }
> = {
  PENDING: {
    label: 'Ko‘rib chiqilmoqda',
    pillClass: 'bg-warning-soft text-warning',
    icon: Clock3,
  },
  APPROVED: {
    label: 'Tasdiqlangan',
    pillClass: 'bg-success-soft text-success',
    icon: CheckCircle2,
  },
  REJECTED: {
    label: 'Rad etilgan',
    pillClass: 'bg-danger-soft text-danger',
    icon: XCircle,
  },
  NONE: {
    label: 'Ariza yuborilmagan',
    pillClass: 'bg-subtle text-[#4c5a51]',
    icon: FileText,
  },
};

function formatDateTime(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('uz-UZ', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function sortByNewestFirst(
  applications: readonly ProviderApplication[],
): ProviderApplication[] {
  return [...applications].sort(
    (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  );
}

function ApplicationStatusBadge({
  status,
}: {
  status: ProviderApplicationStatus | 'NONE';
}) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold',
        meta.pillClass,
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {meta.label}
    </span>
  );
}

function StatusIconCircle({
  tone,
  icon: Icon,
}: {
  tone: StatusTone;
  icon: DashboardIcon;
}) {
  const toneClass: Record<StatusTone, string> = {
    success: 'bg-success-soft text-success',
    warning: 'bg-warning-soft text-warning',
    danger: 'bg-danger-soft text-danger',
    neutral: 'bg-mint text-primary',
  };

  return (
    <span
      className={cn(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ring-primary/10',
        toneClass[tone],
      )}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
    </span>
  );
}

function MetaItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11.5px] font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-[13.5px] font-semibold text-ink">{children}</dd>
    </div>
  );
}

function DateValue({ value }: { value: string | null | undefined }) {
  const formatted = formatDateTime(value);
  if (!value || !formatted) {
    return <>—</>;
  }
  return <time dateTime={value}>{formatted}</time>;
}

function RejectionReasonBox({ reason }: { reason: string | null }) {
  return (
    <div className="mt-4 rounded-xl bg-danger-soft/70 px-4 py-3">
      <p className="text-[12px] font-bold uppercase tracking-wide text-danger">
        Rad etish sababi
      </p>
      <p className="mt-1 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-[#7a2b2b]">
        {reason ?? 'Rad etish sababi ko‘rsatilmagan.'}
      </p>
    </div>
  );
}

interface NextStep {
  title: string;
  text: string;
  state: 'done' | 'current' | 'rejected' | 'upcoming';
}

function resolveNextSteps(view: ApplicationView, hasApplications: boolean): NextStep[] {
  const decisionStep: NextStep =
    view === 'approved'
      ? {
          title: 'Provayder maqomi berildi',
          text: 'Veterinariya profili va dorixona bo‘limlarini boshqarish sizga ochiq.',
          state: 'done',
        }
      : view === 'rejected'
        ? {
            title: 'Arizani qayta yuborish',
            text: 'Sababni ko‘ring va ma’lumotingizni to‘ldirib, yangi ariza yuboring.',
            state: 'rejected',
          }
        : view === 'pending'
          ? {
              title: 'Qaror kutilmoqda',
              text: 'Administrator qaroridan so‘ng holat shu sahifada yangilanadi.',
              state: 'upcoming',
            }
          : {
              title: 'Qaror qabul qilinishi',
              text: 'Tasdiqlangach, provayder maqomi akkauntingizga avtomatik beriladi.',
              state: 'upcoming',
            };

  return [
    {
      title: 'Ariza yuborish',
      text: 'Kasbiy ma’lumotingizni izohda yozib, arizani administratorga yuboring.',
      state: hasApplications ? 'done' : 'current',
    },
    {
      title: 'Administrator ko‘rib chiqishi',
      text: 'Administrator arizangizni tekshirib, tasdiqlash yoki rad etish haqida qaror qabul qiladi.',
      state: view === 'pending' ? 'current' : hasApplications ? 'done' : 'upcoming',
    },
    decisionStep,
  ];
}

function NextStepsCard({ view, hasApplications }: { view: ApplicationView; hasApplications: boolean }) {
  const steps = resolveNextSteps(view, hasApplications);

  return (
    <section aria-labelledby="next-steps-heading" className={cn(CARD_CLASS, 'p-4 sm:p-5')}>
      <h2
        id="next-steps-heading"
        className="flex items-center gap-2 text-[15px] font-bold tracking-tight text-ink"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-mint text-primary">
          <ListChecks className="h-4 w-4" aria-hidden="true" />
        </span>
        Keyingi qadamlar
      </h2>

      <ol className="mt-3.5 space-y-3.5">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-2.5">
            <span
              aria-hidden="true"
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold',
                step.state === 'done' && 'bg-success-soft text-success',
                step.state === 'current' && 'bg-mint text-primary ring-1 ring-primary/25',
                step.state === 'rejected' && 'bg-danger-soft text-danger',
                step.state === 'upcoming' && 'bg-subtle text-muted-foreground',
              )}
            >
              {step.state === 'done' ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : step.state === 'rejected' ? (
                <XCircle className="h-4 w-4" />
              ) : (
                index + 1
              )}
            </span>
            <div className="min-w-0">
              <h3 className="text-[13px] font-semibold text-ink">{step.title}</h3>
              <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
                {step.text}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ApplicationNotesCard() {
  return (
    <section aria-labelledby="application-notes-heading" className={cn(CARD_CLASS, 'p-4 sm:p-5')}>
      <h2
        id="application-notes-heading"
        className="flex items-center gap-2 text-[15px] font-bold tracking-tight text-ink"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-warning-soft text-warning">
          <Info className="h-4 w-4" aria-hidden="true" />
        </span>
        E’tibor bering
      </h2>

      <ul className="mt-3 space-y-2.5 text-[12.5px] leading-relaxed text-[#4c5a51]">
        <li>
          Bir vaqtning o‘zida faqat bitta faol (ko‘rib chiqilayotgan) ariza
          bo‘lishi mumkin.
        </li>
        <li>
          Ariza rad etilsa, sababni inobatga olib qayta ariza yuborishingiz
          mumkin.
        </li>
        <li>
          Ariza tasdiqlangach, provayder maqomi akkauntingizga avtomatik
          beriladi.
        </li>
      </ul>
    </section>
  );
}

function ProviderApplicationSkeleton() {
  return (
    <div className="grid items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <p role="status" className="sr-only">
        Yuklanmoqda…
      </p>

      <div className="min-w-0 space-y-4 sm:space-y-5" aria-hidden="true">
        <div className={cn(CARD_CLASS, 'p-5 sm:p-6')}>
          <div className="flex items-start gap-3.5">
            <span className="h-11 w-11 shrink-0 animate-pulse rounded-xl bg-line/70" />
            <div className="min-w-0 flex-1 space-y-2.5">
              <span className="block h-5 w-56 max-w-full animate-pulse rounded bg-line/70" />
              <span className="block h-4 w-full max-w-xl animate-pulse rounded bg-line/60" />
              <span className="block h-4 w-3/4 max-w-lg animate-pulse rounded bg-line/60" />
            </div>
          </div>
          <div className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
            <span className="block h-9 animate-pulse rounded bg-line/60" />
            <span className="block h-9 animate-pulse rounded bg-line/60" />
            <span className="block h-9 animate-pulse rounded bg-line/60" />
          </div>
        </div>

        <div className={cn(CARD_CLASS, 'space-y-3 p-5 sm:p-6')}>
          <span className="block h-5 w-40 animate-pulse rounded bg-line/70" />
          <span className="block h-24 animate-pulse rounded-xl bg-line/60" />
          <span className="block h-11 w-44 animate-pulse rounded-full bg-line/70" />
        </div>
      </div>

      <div className="min-w-0 space-y-4 sm:space-y-5" aria-hidden="true">
        <div className={cn(CARD_CLASS, 'space-y-3 p-5')}>
          <span className="block h-5 w-36 animate-pulse rounded bg-line/70" />
          <span className="block h-4 w-full animate-pulse rounded bg-line/60" />
          <span className="block h-4 w-5/6 animate-pulse rounded bg-line/60" />
          <span className="block h-4 w-4/6 animate-pulse rounded bg-line/60" />
        </div>
      </div>
    </div>
  );
}

export function ProviderApplicationPage() {
  const { user } = useAuth();
  const [justSubmitted, setJustSubmitted] = useState(false);
  const {
    data: applications = [],
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: providerApplicationQueryKeys.mine,
    queryFn: fetchMyProviderApplications,
    retry: false,
  });

  if (!user) {
    return null;
  }

  const sortedApplications = sortByNewestFirst(applications);
  const latestApplication = sortedApplications[0] ?? null;
  const pendingApplication =
    sortedApplications.find((application) => application.status === 'PENDING') ?? null;
  const isProvider = hasRole(user, 'PROVIDER');
  const isAdmin = hasRole(user, 'ADMIN');

  const view: ApplicationView =
    latestApplication?.status === 'APPROVED' || isProvider
      ? 'approved'
      : pendingApplication
        ? 'pending'
        : latestApplication?.status === 'REJECTED'
          ? 'rejected'
          : isAdmin
            ? 'admin'
            : 'none';

  const showForm = view === 'none' || view === 'rejected';
  const statusApplication =
    view === 'pending'
      ? pendingApplication
      : view === 'rejected'
        ? latestApplication
        : view === 'approved' && latestApplication?.status === 'APPROVED'
          ? latestApplication
          : null;

  const headerBadgeStatus: ProviderApplicationStatus | 'NONE' =
    view === 'pending'
      ? 'PENDING'
      : view === 'approved'
        ? 'APPROVED'
        : view === 'rejected'
          ? 'REJECTED'
          : 'NONE';

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <header className={cn(CARD_CLASS, 'p-5 sm:p-6')}>
        <nav
          aria-label="Breadcrumb"
          className="text-[11.5px] font-medium text-muted-foreground"
        >
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link
                to="/"
                className="rounded hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                VetConnect
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link
                to="/profile"
                className="rounded hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Panel
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="font-semibold text-[#41504a]">
              Provayder arizasi
            </li>
          </ol>
        </nav>

        <div className="mt-3 flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint text-primary ring-1 ring-primary/10 sm:h-11 sm:w-11">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="text-[1.5rem] font-extrabold leading-tight tracking-tight text-ink sm:text-[1.75rem]">
                Provayder arizasi
              </h1>
              <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted-foreground sm:text-sm">
                Veterinariya mutaxassisi yoki veterinariya dorixonasi egasi
                sifatida VetConnect platformasida faoliyat yuritish uchun
                ariza yuboring.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
            {isLoading || isError ? (
              <span
                aria-hidden="true"
                className="h-7 w-32 animate-pulse rounded-full bg-line/70"
              />
            ) : view === 'admin' ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-subtle px-2.5 py-1 text-[11.5px] font-semibold text-[#4c5a51]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Administrator
              </span>
            ) : (
              <ApplicationStatusBadge status={headerBadgeStatus} />
            )}

            {showForm && !isLoading && !isError ? (
              <Button asChild className="h-9 rounded-full px-4 text-[12.5px] font-semibold">
                <a href="#provider-application-form">
                  {view === 'rejected' ? 'Qayta ariza berish' : 'Arizani to‘ldirish'}
                </a>
              </Button>
            ) : null}

            {view === 'approved' && !isLoading && !isError ? (
              <Button
                asChild
                variant="outline"
                className="h-9 rounded-full border-line bg-white px-4 text-[12.5px] font-semibold"
              >
                <Link to="/profile">
                  Bosh panel
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            ) : null}

            {view === 'pending' && !isLoading && !isError ? (
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-full border-line bg-white px-4 text-[12.5px] font-semibold"
                onClick={() => void refetch()}
                disabled={isFetching}
              >
                <RefreshCw
                  className={cn('h-4 w-4', isFetching && 'animate-spin')}
                  aria-hidden="true"
                />
                Holatni yangilash
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {isLoading ? (
        <ProviderApplicationSkeleton />
      ) : isError ? (
        <section
          role="alert"
          aria-labelledby="provider-application-error-heading"
          className={cn(CARD_CLASS, 'flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:p-6')}
        >
          <StatusIconCircle tone="danger" icon={AlertTriangle} />
          <div className="min-w-0 flex-1">
            <h2
              id="provider-application-error-heading"
              className="text-[15px] font-bold tracking-tight text-ink"
            >
              Arizalar ma’lumotini yuklab bo‘lmadi
            </h2>
            <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-muted-foreground">
              Internet aloqasini tekshirib, sahifani qayta yuklab ko‘ring.
              Ariza holatingiz serverda saqlanadi va yo‘qolmaydi.
            </p>
            <Button
              type="button"
              variant="outline"
              className="mt-4 h-9 rounded-full border-line bg-white px-4 text-[12.5px] font-semibold"
              onClick={() => void refetch()}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Qayta urinish
            </Button>
          </div>
        </section>
      ) : (
        <div className="grid items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-4 sm:space-y-5">
            {justSubmitted ? (
              <p
                role="status"
                className="flex items-start gap-3 rounded-2xl border border-success/25 bg-success-soft px-4 py-3.5 sm:px-5"
              >
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-success"
                  aria-hidden="true"
                />
                <span>
                  <span className="block text-[13.5px] font-semibold text-ink">
                    Arizangiz muvaffaqiyatli yuborildi
                  </span>
                  <span className="mt-0.5 block text-[12.5px] leading-relaxed text-[#41504a]">
                    Administrator arizangizni ko‘rib chiqadi. Ariza holati
                    quyida ko‘rsatilgan.
                  </span>
                </span>
              </p>
            ) : null}

            {/* ------- Application status overview ------- */}
            {view === 'pending' && pendingApplication ? (
              <section
                aria-labelledby="application-status-heading"
                className={cn(CARD_CLASS, 'p-5 sm:p-6')}
              >
                <div className="flex items-start gap-3.5">
                  <StatusIconCircle tone="warning" icon={Clock3} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <h2
                        id="application-status-heading"
                        className="text-[1.05rem] font-extrabold tracking-tight text-ink sm:text-lg"
                      >
                        Ariza ko‘rib chiqilmoqda
                      </h2>
                      <ApplicationStatusBadge status="PENDING" />
                    </div>
                    <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
                      Arizangiz administrator tomonidan ko‘rib chiqilmoqda.
                      Qaror qabul qilingach, provayder maqomi beriladi yoki
                      rad etish sababi shu sahifada ko‘rsatiladi. Faol ariza
                      mavjud bo‘lgani uchun yangi ariza yuborish hozircha
                      mumkin emas.
                    </p>
                  </div>
                </div>

                <dl className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
                  <MetaItem label="Yuborilgan sana">
                    <DateValue value={pendingApplication.createdAt} />
                  </MetaItem>
                  <MetaItem label="Holat">Ko‘rib chiqilmoqda</MetaItem>
                  <MetaItem label="Keyingi qadam">Administrator qarori</MetaItem>
                </dl>
              </section>
            ) : view === 'approved' ? (
              <section
                aria-labelledby="application-status-heading"
                className={cn(CARD_CLASS, 'p-5 sm:p-6')}
              >
                <div className="flex items-start gap-3.5">
                  <StatusIconCircle tone="success" icon={CheckCircle2} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <h2
                        id="application-status-heading"
                        className="text-[1.05rem] font-extrabold tracking-tight text-ink sm:text-lg"
                      >
                        Provayder maqomi tasdiqlandi
                      </h2>
                      <ApplicationStatusBadge status="APPROVED" />
                    </div>
                    <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
                      Tabriklaymiz! Provayder maqomi sizning hisobingizda
                      faol. Endi veterinariya profili va dorixona
                      bo‘limlarini boshqarish imkoniyatidan foydalanishingiz
                      mumkin.
                    </p>
                  </div>
                </div>

                <dl className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
                  {statusApplication?.reviewedAt ? (
                    <MetaItem label="Tasdiqlangan sana">
                      <DateValue value={statusApplication.reviewedAt} />
                    </MetaItem>
                  ) : null}
                  {statusApplication ? (
                    <MetaItem label="Yuborilgan sana">
                      <DateValue value={statusApplication.createdAt} />
                    </MetaItem>
                  ) : null}
                  <MetaItem label="Provayder maqomi">Faol</MetaItem>
                </dl>

                <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <Button asChild className="h-10 w-full rounded-full px-5 text-[13px] font-semibold sm:w-auto">
                    <Link to="/provider/veterinary-profile">
                      Veterinar profilim
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    className="h-10 w-full rounded-full border-line bg-white px-5 text-[13px] font-semibold sm:w-auto"
                  >
                    <Link to="/provider/pharmacies">Dorixonalarim</Link>
                  </Button>
                </div>
              </section>
            ) : view === 'rejected' && latestApplication ? (
              <section
                aria-labelledby="application-status-heading"
                className={cn(CARD_CLASS, 'p-5 sm:p-6')}
              >
                <div className="flex items-start gap-3.5">
                  <StatusIconCircle tone="danger" icon={XCircle} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <h2
                        id="application-status-heading"
                        className="text-[1.05rem] font-extrabold tracking-tight text-ink sm:text-lg"
                      >
                        Ariza rad etildi
                      </h2>
                      <ApplicationStatusBadge status="REJECTED" />
                    </div>
                    <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
                      Arizangiz administrator tomonidan rad etildi. Sababni
                      inobatga olib, ma’lumotlaringizni to‘ldirib qayta ariza
                      yuborishingiz mumkin — ariza shakli quyida joylashgan.
                    </p>
                  </div>
                </div>

                <RejectionReasonBox reason={latestApplication.rejectionReason} />

                <dl className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
                  <MetaItem label="Yuborilgan sana">
                    <DateValue value={latestApplication.createdAt} />
                  </MetaItem>
                  {latestApplication.reviewedAt ? (
                    <MetaItem label="Rad etilgan sana">
                      <DateValue value={latestApplication.reviewedAt} />
                    </MetaItem>
                  ) : null}
                  <MetaItem label="Holat">Rad etilgan</MetaItem>
                </dl>
              </section>
            ) : view === 'admin' ? (
              <section
                aria-labelledby="application-status-heading"
                className={cn(CARD_CLASS, 'p-5 sm:p-6')}
              >
                <div className="flex items-start gap-3.5">
                  <StatusIconCircle tone="neutral" icon={ShieldCheck} />
                  <div className="min-w-0 flex-1">
                    <h2
                      id="application-status-heading"
                      className="text-[1.05rem] font-extrabold tracking-tight text-ink sm:text-lg"
                    >
                      Administrator hisobi
                    </h2>
                    <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
                      Administrator akkauntlari provayder arizasi yubormaydi:
                      bu rol platformani boshqarish uchun beriladi. Provayder
                      arizasini faqat oddiy foydalanuvchilar yuborishi
                      mumkin.
                    </p>
                  </div>
                </div>

                <dl className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
                  <MetaItem label="Joriy rol">Administrator</MetaItem>
                  <MetaItem label="Provayder arizasi">Talab qilinmaydi</MetaItem>
                </dl>

                <div className="mt-5">
                  <Button
                    asChild
                    variant="outline"
                    className="h-10 w-full rounded-full border-line bg-white px-5 text-[13px] font-semibold sm:w-auto"
                  >
                    <Link to="/profile">
                      Bosh panel
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </section>
            ) : (
              <section
                aria-labelledby="application-status-heading"
                className={cn(CARD_CLASS, 'p-5 sm:p-6')}
              >
                <div className="flex items-start gap-3.5">
                  <StatusIconCircle tone="neutral" icon={FileText} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <h2
                        id="application-status-heading"
                        className="text-[1.05rem] font-extrabold tracking-tight text-ink sm:text-lg"
                      >
                        Provayder bo‘lish uchun ariza yuboring
                      </h2>
                      <ApplicationStatusBadge status="NONE" />
                    </div>
                    <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
                      Hozircha provayder arizangiz mavjud emas. Arizangiz
                      tasdiqlangach, veterinariya profili va dorixona
                      bo‘limlarini boshqarish imkoniyatiga ega bo‘lasiz.
                    </p>
                  </div>
                </div>

                <ul className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-mint text-primary">
                      <Stethoscope className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-[13px] font-semibold text-ink">
                        Veterinar profili
                      </span>
                      <span className="mt-0.5 block text-[12px] leading-relaxed text-muted-foreground">
                        Mutaxassislik va tajribangiz bilan ommaviy profil yarating.
                      </span>
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-mint text-primary">
                      <Store className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-[13px] font-semibold text-ink">
                        Dorixona bo‘limlari
                      </span>
                      <span className="mt-0.5 block text-[12px] leading-relaxed text-muted-foreground">
                        Dorixona filiallaringizni platformada boshqaring.
                      </span>
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-mint text-primary">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-[13px] font-semibold text-ink">
                        Tasdiqlangan maqom
                      </span>
                      <span className="mt-0.5 block text-[12px] leading-relaxed text-muted-foreground">
                        Arizangiz administrator tomonidan ko‘rib chiqiladi.
                      </span>
                    </span>
                  </li>
                </ul>
              </section>
            )}

            {/* ------- Application form (only when eligible) ------- */}
            {showForm ? (
              <section
                id="provider-application-form"
                aria-labelledby="provider-application-form-heading"
                className={cn(CARD_CLASS, 'scroll-mt-28 p-5 sm:p-6')}
              >
                <h2
                  id="provider-application-form-heading"
                  className="text-[1.05rem] font-extrabold tracking-tight text-ink sm:text-lg"
                >
                  {view === 'rejected' ? 'Qayta ariza yuborish' : 'Yangi ariza'}
                </h2>
                <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
                  {view === 'rejected'
                    ? 'Avvalgi arizangizdagi kamchiliklarni bartaraf etib, yangi ariza yuboring.'
                    : 'Ariza administrator tomonidan ko‘rib chiqiladi. Kasbiy va tashkilot ma’lumotlarini izohda yozing.'}
                </p>

                <div className="mt-5">
                  <ProviderApplicationForm
                    user={user}
                    onSubmitted={() => setJustSubmitted(true)}
                  />
                </div>
              </section>
            ) : null}

            {/* ------- Application history ------- */}
            <section
              aria-labelledby="application-history-heading"
              className={cn(CARD_CLASS, 'p-5 sm:p-6')}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2
                    id="application-history-heading"
                    className="flex items-center gap-2 text-[1.05rem] font-extrabold tracking-tight text-ink sm:text-lg"
                  >
                    <History className="h-5 w-5 text-primary" aria-hidden="true" />
                    Arizalar tarixi
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                    Yuborilgan arizalar va ularning holati, yangisi avval
                    ko‘rinadigan tartibda.
                  </p>
                </div>
                {sortedApplications.length > 0 ? (
                  <span className="inline-flex shrink-0 items-center rounded-full bg-subtle px-2.5 py-1 text-[11.5px] font-semibold text-[#4c5a51]">
                    {sortedApplications.length} ta ariza
                  </span>
                ) : null}
              </div>

              {sortedApplications.length === 0 ? (
                <div className="mt-4 flex items-start gap-3 rounded-xl border border-dashed border-line bg-subtle/60 px-4 py-5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-mint text-primary">
                    <FileText className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-ink">
                      Hozircha arizalar tarixi yo‘q
                    </p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">
                      Ariza yuborganingizdan so‘ng u shu yerda ko‘rinadi va
                      holatini kuzatishingiz mumkin.
                    </p>
                  </div>
                </div>
              ) : (
                <ol className="mt-4 space-y-3">
                  {sortedApplications.map((application) => {
                    const meta = STATUS_META[application.status];
                    const Icon = meta.icon;

                    return (
                      <li key={application.id} className="flex min-w-0 gap-3">
                        <span
                          aria-hidden="true"
                          className={cn(
                            'mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 ring-primary/10',
                            meta.pillClass,
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <article className="min-w-0 flex-1 rounded-xl border border-line bg-subtle/50 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                            <ApplicationStatusBadge status={application.status} />
                            <time
                              dateTime={application.createdAt}
                              className="text-[12px] text-muted-foreground"
                            >
                              <DateValue value={application.createdAt} />
                            </time>
                          </div>

                          <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
                            <div className="min-w-0">
                              <dt className="text-[11.5px] font-medium text-muted-foreground">
                                Yuborilgan sana
                              </dt>
                              <dd className="mt-0.5 text-[12.5px] font-semibold text-ink">
                                <DateValue value={application.createdAt} />
                              </dd>
                            </div>
                            {application.reviewedAt ? (
                              <div className="min-w-0">
                                <dt className="text-[11.5px] font-medium text-muted-foreground">
                                  Ko‘rib chiqilgan sana
                                </dt>
                                <dd className="mt-0.5 text-[12.5px] font-semibold text-ink">
                                  <DateValue value={application.reviewedAt} />
                                </dd>
                              </div>
                            ) : null}
                          </dl>

                          {application.applicationNote ? (
                            <p className="mt-3 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[#41504a]">
                              <span className="font-semibold text-ink">
                                Ariza izohi:{' '}
                              </span>
                              {application.applicationNote}
                            </p>
                          ) : null}

                          {application.status === 'REJECTED' ? (
                            <div className="mt-3 rounded-lg bg-danger-soft/70 px-3 py-2.5">
                              <p className="whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-[#7a2b2b]">
                                <span className="font-semibold">
                                  Rad etish sababi:{' '}
                                </span>
                                {application.rejectionReason ??
                                  'Rad etish sababi ko‘rsatilmagan.'}
                              </p>
                            </div>
                          ) : null}
                        </article>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </div>

          <aside
            aria-label="Ariza bo‘yicha qo‘shimcha ma’lumot"
            className="min-w-0 space-y-4 sm:space-y-5 xl:sticky xl:top-[92px]"
          >
            <NextStepsCard view={view} hasApplications={sortedApplications.length > 0} />
            <ApplicationNotesCard />
          </aside>
        </div>
      )}
    </div>
  );
}
