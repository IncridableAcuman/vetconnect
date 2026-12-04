import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  ShieldCheck,
  UserRound,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  fetchMyProviderApplications,
  providerApplicationQueryKeys,
  type ProviderApplication,
  type ProviderApplicationStatus,
} from '@/entities/provider-application';
import { hasRole, type UserProfile } from '@/entities/user/model';
import { cn } from '@/shared/lib/cn';
import type { DashboardIcon } from '../model/navigation';

type Tone = 'success' | 'warning' | 'danger' | 'neutral';

const TONE_CLASSES: Record<Tone, string> = {
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-subtle text-[#4c5a51]',
};

const APPLICATION_TONES: Record<ProviderApplicationStatus, Tone> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
};

const APPLICATION_LABELS: Record<ProviderApplicationStatus, string> = {
  PENDING: 'Ko‘rib chiqilmoqda',
  APPROVED: 'Tasdiqlangan',
  REJECTED: 'Rad etilgan',
};

function roleLabel(user: UserProfile): string {
  if (hasRole(user, 'ADMIN')) {
    return 'Administrator';
  }
  if (hasRole(user, 'PROVIDER')) {
    return 'Provayder';
  }
  return 'Foydalanuvchi';
}

function latestApplication(
  applications: readonly ProviderApplication[],
): ProviderApplication | undefined {
  return [...applications].sort(
    (left, right) =>
      new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  )[0];
}

function StatusPill({
  tone,
  icon: Icon,
  children,
}: {
  tone: Tone;
  icon: DashboardIcon;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold',
        TONE_CLASSES[tone],
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {children}
    </span>
  );
}

function SkeletonLine({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('block animate-pulse rounded bg-line/70', className)}
    />
  );
}

interface ProfileStatusCardProps {
  user: UserProfile;
}

export function ProfileStatusCard({ user }: ProfileStatusCardProps) {
  const { data: applications = [], isLoading, isError, refetch } = useQuery({
    queryKey: providerApplicationQueryKeys.mine,
    queryFn: fetchMyProviderApplications,
    staleTime: 60_000,
    retry: false,
  });

  const isProvider = hasRole(user, 'PROVIDER') || hasRole(user, 'ADMIN');
  const latest = latestApplication(applications);
  const applicationStatus: ProviderApplicationStatus | null = latest?.status ?? null;

  const action = isProvider
    ? { label: 'Profilni tahrirlash', to: '/profile/edit' }
    : applicationStatus === 'PENDING'
      ? { label: 'Ariza holatini ko‘rish', to: '/provider-application' }
      : applicationStatus === 'REJECTED'
        ? { label: 'Qayta ariza berish', to: '/provider-application' }
        : { label: 'Ariza berish', to: '/provider-application' };

  return (
    <section
      aria-labelledby="profile-status-heading"
      className="rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(13,43,29,0.04)] sm:p-5"
    >
      <h2
        id="profile-status-heading"
        className="text-[15px] font-bold tracking-tight text-ink"
      >
        Profil holati
      </h2>

      <div className="mt-3.5">
        {user.accountStatus === 'ACTIVE' ? (
          <StatusPill tone="success" icon={CheckCircle2}>
            Faol hisob
          </StatusPill>
        ) : (
          <StatusPill tone="danger" icon={XCircle}>
            Bloklangan hisob
          </StatusPill>
        )}
      </div>

      <dl className="mt-4 space-y-2.5 border-t border-line pt-4">
        <div className="flex items-center justify-between gap-3">
          <dt className="flex items-center gap-2 text-[12px] text-muted-foreground">
            <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
            Rol
          </dt>
          <dd className="text-[12.5px] font-semibold text-ink">{roleLabel(user)}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[12px] text-muted-foreground">Telefon</dt>
          <dd className="truncate text-[12.5px] font-semibold text-ink">
            {user.phoneNumber}
          </dd>
        </div>
        <div className="flex items-start justify-between gap-3">
          <dt className="flex items-center gap-2 pt-1 text-[12px] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Provayder arizasi
          </dt>
          <dd className="text-right">
            {isProvider ? (
              <StatusPill tone="success" icon={ShieldCheck}>
                Maqom faol
              </StatusPill>
            ) : isLoading ? (
              <SkeletonLine className="ml-auto h-5 w-24 rounded-full" />
            ) : isError ? (
              <span className="inline-flex flex-col items-end gap-1">
                <StatusPill tone="neutral" icon={AlertTriangle}>
                  Tekshirib bo‘lmadi
                </StatusPill>
                <button
                  type="button"
                  onClick={() => void refetch()}
                  className="text-[11px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Qayta urinish
                </button>
              </span>
            ) : applicationStatus ? (
              <StatusPill
                tone={APPLICATION_TONES[applicationStatus]}
                icon={
                  applicationStatus === 'PENDING'
                    ? Clock3
                    : applicationStatus === 'APPROVED'
                      ? CheckCircle2
                      : XCircle
                }
              >
                {APPLICATION_LABELS[applicationStatus]}
              </StatusPill>
            ) : (
              <StatusPill tone="neutral" icon={Clock3}>
                Yuborilmagan
              </StatusPill>
            )}
          </dd>
        </div>
      </dl>

      <Link
        to={action.to}
        className="mt-4 inline-flex h-9 w-full items-center justify-center rounded-full bg-primary px-4 text-[12px] font-semibold text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {action.label}
      </Link>
    </section>
  );
}
