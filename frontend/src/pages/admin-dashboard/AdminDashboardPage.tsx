import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  ClipboardCheck,
  Clock,
  Database,
  FileCheck2,
  History,
  PawPrint,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Store,
  TrendingUp,
  UserCheck,
  UserRound,
  Users,
  UserX,
  Briefcase,
} from 'lucide-react';
import { useOptionalAuth } from '@/app/providers/AuthProvider';
import { cn } from '@/shared/lib/cn';
import { DashboardSkeleton } from '@/shared/ui/loading';
import {
  ChartCard,
  DonutChart,
  LineChart,
  StackedBarChart,
  formatNumber,
  type ChartState,
  type SeriesPoint,
} from '@/shared/ui/charts';
import { dashboardApi } from '@/entities/dashboard';
import type {
  AdminAnalyticsResponse,
  AdminDashboardResponse,
  DashboardRangePreset,
  DailySeriesPoint,
} from '@/entities/dashboard';

const RANGE_OPTIONS: Array<{ id: DashboardRangePreset; label: string; days: number }> = [
  { id: '7d', label: '7 kun', days: 7 },
  { id: '30d', label: '30 kun', days: 30 },
  { id: '90d', label: '90 kun', days: 90 },
];

const ACTION_LABELS: Record<string, string> = {
  APPROVE: 'Tasdiqlash',
  REJECT: 'Rad etish',
  BLOCK_USER: 'Bloklash',
  UNBLOCK_USER: 'Blokdan chiqarish',
  ACTIVATE: 'Faollashtirish',
  DEACTIVATE: 'Nofaol qilish',
  SOFT_DELETE: 'O‘chirish',
  RESTORE: 'Tiklash',
};

const TARGET_LABELS: Record<string, string> = {
  VETERINARIAN_PROFILE: 'Veterinar profili',
  PHARMACY_PROFILE: 'Dorixona filiali',
  LIVESTOCK_LISTING: 'Chorva e’loni',
  USER: 'Foydalanuvchi',
  PROVIDER_APPLICATION: 'Provayder arizasi',
};

const COLORS = {
  primary: '#1b7a43',
  emerald: '#10b981',
  amber: '#f59e0b',
  red: '#ef4444',
  blue: '#3b82f6',
  violet: '#8b5cf6',
  slate: '#94a3b8',
};

function utcDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function rangeForDays(days: number): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - (days - 1));
  return { from: utcDateString(from), to: utcDateString(to) };
}

function shortDate(iso: string): string {
  const [, month, day] = iso.split('-');
  return `${day}.${month}`;
}

function toSeries(points: DailySeriesPoint[] | undefined): SeriesPoint[] {
  if (!Array.isArray(points)) return [];
  return points.map((point) => ({ label: shortDate(point.date), value: point.count }));
}

function hasValues(points: DailySeriesPoint[] | undefined): boolean {
  return Array.isArray(points) && points.some((point) => point.count > 0);
}

function analyticsState(
  isLoading: boolean,
  isError: boolean,
  points: DailySeriesPoint[] | undefined,
): ChartState {
  if (isLoading) return 'loading';
  if (isError) return 'error';
  if (!hasValues(points)) return 'empty';
  return 'ready';
}

// ------------------------------------------------------------------ KPI card

interface KpiCardProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  value: number;
  description: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
}

const TONE_CLASSES: Record<NonNullable<KpiCardProps['tone']>, string> = {
  primary: 'bg-mint text-primary',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  neutral: 'bg-subtle text-[#4c5a51]',
};

function KpiCard({ icon: Icon, title, value, description, tone = 'primary' }: KpiCardProps) {
  return (
    <div className="flex min-h-[112px] flex-col justify-between rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(13,43,29,0.04)]">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12px] font-semibold leading-snug text-muted-foreground">{title}</p>
        <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', TONE_CLASSES[tone])}>
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
      </div>
      <div>
        <p className="mt-2 text-2xl font-extrabold tabular-nums tracking-tight text-ink">
          {formatNumber(value)}
        </p>
        <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

// ------------------------------------------------------- recent activity

function RecentActivityTable({ actions }: { actions: AdminDashboardResponse['recentActivity']['actions'] }) {
  if (actions.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-white p-5 text-center">
        <p className="text-sm text-muted-foreground">Hozircha moderatsiya harakatlari yo&apos;q.</p>
      </div>
    );
  }

  const actionIcon = (actionType: string) => {
    switch (actionType) {
      case 'APPROVE':
        return <UserCheck className="h-4 w-4 text-success" />;
      case 'REJECT':
        return <UserX className="h-4 w-4 text-danger" />;
      case 'BLOCK_USER':
        return <ShieldAlert className="h-4 w-4 text-warning" />;
      case 'UNBLOCK_USER':
        return <UserCheck className="h-4 w-4 text-info" />;
      default:
        return <Clock className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString('uz-UZ', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-bold text-ink">So&apos;nggi moderatsiya harakatlari</h2>
        </div>
        <Link
          to="/admin/activity-log"
          className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-primary hover:underline"
        >
          Barchasi
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-sm">
          <thead>
            <tr className="border-b border-line bg-subtle/50 text-left text-muted-foreground">
              <th className="px-4 py-3 font-medium">Harakat</th>
              <th className="px-4 py-3 font-medium">Ob&apos;yekt</th>
              <th className="px-4 py-3 font-medium">Moderator</th>
              <th className="px-4 py-3 font-medium">Sabab</th>
              <th className="px-4 py-3 font-medium">Vaqt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {actions.map((action) => (
              <tr key={action.id} className="hover:bg-subtle/30">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    {actionIcon(action.actionType)}
                    <span className="capitalize text-ink">
                      {action.actionType.toLowerCase().replace('_', ' ')}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div>
                    <p className="text-ink">{TARGET_LABELS[action.targetType] ?? action.targetType}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {action.targetId.slice(0, 8)}...
                    </p>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                  {action.moderatorId.slice(0, 8)}...
                </td>
                <td className="max-w-xs truncate px-4 py-3 text-muted-foreground">
                  {action.reason ?? '—'}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                  {formatDate(action.createdAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// -------------------------------------------------------------- error state

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
      <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
      <h3 className="mt-3 text-lg font-semibold text-red-800">Ma&apos;lumotlarni yuklashda xatolik</h3>
      <p className="mt-1 text-sm text-red-600">{message}</p>
      <button
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
      >
        Qayta urinib ko&apos;rish
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- page

export function AdminDashboardPage() {
  const [preset, setPreset] = useState<DashboardRangePreset>('30d');
  const initial = useMemo(() => rangeForDays(30), []);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);

  const dashboard = useQuery<AdminDashboardResponse, Error>({
    queryKey: ['admin-dashboard'],
    queryFn: dashboardApi.getDashboard,
    retry: 1,
  });

  const rangeValid = from !== '' && to !== '' && from <= to;
  const analytics = useQuery<AdminAnalyticsResponse, Error>({
    queryKey: ['admin-dashboard-analytics', from, to],
    queryFn: () => dashboardApi.getAnalytics(from, to),
    enabled: rangeValid,
    retry: 1,
  });

  const today = new Date().toLocaleDateString('uz-UZ', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const applyPreset = (next: DashboardRangePreset, days: number) => {
    const range = rangeForDays(days);
    setPreset(next);
    setFrom(range.from);
    setTo(range.to);
  };

  if (dashboard.isLoading) {
    return <DashboardSkeleton />;
  }

  if (dashboard.isError) {
    return (
      <div className="space-y-6">
        <PageHeader today={today} />
        <ErrorState message={dashboard.error.message} onRetry={() => dashboard.refetch()} />
      </div>
    );
  }

  const d = dashboard.data!;
  const analyticsData = analytics.data;
  const a = analyticsData;

  const pendingModeration = d.veterinary.pending + d.pharmacy.pending + d.livestock.pendingModeration;
  const approvedModeration = d.veterinary.approved + d.pharmacy.approved + d.livestock.approved;
  const rejectedModeration = d.veterinary.rejected + d.pharmacy.rejected + d.livestock.rejected;

  const rangeLabel = `${from} → ${to}`;

  return (
    <div className="space-y-6">
      <PageHeader today={today} />

      {/* Range filters apply to historical charts only. */}
      <section
        aria-label="Davr filtri"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 shadow-[0_1px_2px_rgba(13,43,29,0.04)]"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <CalendarDays className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="text-[12px] font-semibold text-ink">Tarixiy ma&apos;lumotlar davri</span>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Tezkor davr tanlash">
            {RANGE_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={preset === option.id}
                onClick={() => applyPreset(option.id, option.days)}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  preset === option.id
                    ? 'bg-mint text-primary'
                    : 'text-muted-foreground hover:bg-subtle hover:text-primary',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            Dan
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => {
                setPreset('custom');
                setFrom(event.target.value);
              }}
              className="h-8 rounded-lg border border-line bg-white px-2 text-[12px] font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <label className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            Gacha
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => {
                setPreset('custom');
                setTo(event.target.value);
              }}
              className="h-8 rounded-lg border border-line bg-white px-2 text-[12px] font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
        </div>
        <p className="w-full text-[11px] text-muted-foreground">
          Filtr faqat vaqt bo&apos;yicha tarixiy grafiklarga ta&apos;sir qiladi. Joriy holat
          ko&apos;rsatkichlari (KPI) umumiy bazadan olinadi va davrga bog&apos;liq emas.
        </p>
        {!rangeValid ? (
          <p role="alert" className="w-full text-[11px] font-semibold text-danger">
            Boshlanish sanasi tugash sanasidan katta bo&apos;lishi mumkin emas.
          </p>
        ) : null}
      </section>

      {/* Current-state KPI overview */}
      <section aria-label="Asosiy ko'rsatkichlar" className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-muted-foreground">
            Joriy holat
          </h2>
          <span className="text-[11px] text-muted-foreground">Filtrlardan mustaqil</span>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
          <KpiCard icon={Users} title="Jami foydalanuvchilar" value={d.users.total} description="Barcha ro'yxatdan o'tgan akkauntlar" />
          <KpiCard icon={UserCheck} title="Faol foydalanuvchilar" value={d.users.active} description="USER/PROVIDER, bloklanmagan" tone="success" />
          <KpiCard icon={UserX} title="Bloklangan" value={d.users.blocked} description="Muzlatilgan akkauntlar" tone="danger" />
          <KpiCard icon={UserRound} title="USER akkauntlari" value={d.users.userRole} description="Foydalanuvchi roli" tone="neutral" />
          <KpiCard icon={Briefcase} title="PROVIDER akkauntlari" value={d.users.providerRole} description="Provayder roli" tone="info" />
          <KpiCard icon={ShieldCheck} title="ADMIN akkauntlari" value={d.users.adminRole} description="Administrator roli" tone="primary" />
          <KpiCard icon={Stethoscope} title="Veterinar profillari" value={d.veterinary.total} description="Jami yaratilgan profillar" tone="info" />
          <KpiCard icon={Store} title="Dorixona filiallari" value={d.pharmacy.total} description="Jami ro'yxatga olingan filiallar" tone="neutral" />
          <KpiCard icon={PawPrint} title="Chorva e'lonlari" value={d.livestock.total} description="O'chirilmagan barcha e'lonlar" tone="primary" />
          <KpiCard icon={Clock} title="Kutilayotgan moderatsiya" value={pendingModeration} description="Vet + dorixona + chorva" tone="warning" />
          <KpiCard icon={ClipboardCheck} title="Tasdiqlangan" value={approvedModeration} description="Moderatsiyadan o'tgan yozuvlar" tone="success" />
          <KpiCard icon={ShieldAlert} title="Rad etilgan" value={rejectedModeration} description="Moderatsiyada rad etilgan" tone="danger" />
        </div>
      </section>

      {/* Historical + distribution charts */}
      <section aria-label="Analitik grafiklar" className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <ChartCard
          className="xl:col-span-7"
          title="Foydalanuvchilar o'sishi"
          description={`Kunlik yangi ro'yxatdan o'tishlar · ${rangeLabel}`}
          icon={<TrendingUp className="h-[18px] w-[18px]" aria-hidden="true" />}
          state={analyticsState(analytics.isLoading, analytics.isError, a?.userRegistrations)}
          errorMessage={analytics.error?.message}
          onRetry={() => analytics.refetch()}
        >
          <LineChart points={toSeries(a?.userRegistrations)} ariaLabel="Kunlik yangi foydalanuvchilar" />
        </ChartCard>

        <ChartCard
          className="xl:col-span-5"
          title="Platforma taqsimoti"
          description="Joriy akkauntlar roli bo'yicha"
          icon={<Users className="h-[18px] w-[18px]" aria-hidden="true" />}
          action={<CurrentBadge />}
        >
          <DonutChart
            ariaLabel="Foydalanuvchilar rollar bo'yicha"
            centerLabel="Akkaunt"
            segments={[
              { label: 'USER', value: d.users.userRole, color: COLORS.primary },
              { label: 'PROVIDER', value: d.users.providerRole, color: COLORS.blue },
              { label: 'ADMIN', value: d.users.adminRole, color: COLORS.violet },
            ]}
          />
        </ChartCard>

        <ChartCard
          className="xl:col-span-6"
          title="Moderatsiya holati"
          description="Joriy holat · vet, dorixona, chorva, arizalar"
          icon={<ClipboardCheck className="h-[18px] w-[18px]" aria-hidden="true" />}
          action={<CurrentBadge />}
        >
          <StackedBarChart
            ariaLabel="Moderatsiya holati modullar bo'yicha"
            categories={[
              {
                label: 'Veterinary',
                segments: [
                  { label: 'Kutilmoqda', value: d.veterinary.pending, color: COLORS.amber },
                  { label: 'Tasdiqlangan', value: d.veterinary.approved, color: COLORS.emerald },
                  { label: 'Rad etilgan', value: d.veterinary.rejected, color: COLORS.red },
                ],
              },
              {
                label: 'Pharmacy',
                segments: [
                  { label: 'Kutilmoqda', value: d.pharmacy.pending, color: COLORS.amber },
                  { label: 'Tasdiqlangan', value: d.pharmacy.approved, color: COLORS.emerald },
                  { label: 'Rad etilgan', value: d.pharmacy.rejected, color: COLORS.red },
                ],
              },
              {
                label: 'Livestock',
                segments: [
                  { label: 'Kutilmoqda', value: d.livestock.pendingModeration, color: COLORS.amber },
                  { label: 'Tasdiqlangan', value: d.livestock.approved, color: COLORS.emerald },
                  { label: 'Rad etilgan', value: d.livestock.rejected, color: COLORS.red },
                ],
              },
              {
                label: 'Provider applications',
                segments: [
                  { label: 'Kutilmoqda', value: d.providerApplications.pending, color: COLORS.amber },
                  { label: 'Tasdiqlangan', value: d.providerApplications.approved, color: COLORS.emerald },
                  { label: 'Rad etilgan', value: d.providerApplications.rejected, color: COLORS.red },
                ],
              },
            ]}
          />
        </ChartCard>

        <ChartCard
          className="xl:col-span-6"
          title="Chorva e'lonlari"
          description="Moderatsiya holati (joriy) va kunlik yaratilish (tarixiy)"
          icon={<PawPrint className="h-[18px] w-[18px]" aria-hidden="true" />}
        >
          <div className="space-y-5">
            <StackedBarChart
              ariaLabel="Chorva e'lonlari moderatsiyasi"
              categories={[
                {
                  label: "E'lonlar",
                  segments: [
                    { label: 'Kutilmoqda', value: d.livestock.pendingModeration, color: COLORS.amber },
                    { label: 'Tasdiqlangan', value: d.livestock.approved, color: COLORS.emerald },
                    { label: 'Rad etilgan', value: d.livestock.rejected, color: COLORS.red },
                  ],
                },
              ]}
            />
            <div className="grid grid-cols-3 gap-2 text-center">
              <MiniStat label="Faol (ACTIVE)" value={d.livestock.active} tone="success" />
              <MiniStat label="Sotilgan (SOLD)" value={d.livestock.sold} tone="info" />
              <MiniStat label="Jami" value={d.livestock.total} tone="neutral" />
            </div>
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Kunlik yangi e&apos;lonlar · {rangeLabel}
              </p>
              <div
                className={cn(
                  analyticsState(analytics.isLoading, analytics.isError, a?.livestockListings) !== 'ready' &&
                    'rounded-xl border border-dashed border-line bg-subtle/60 px-3 py-6 text-center text-xs text-muted-foreground',
                )}
              >
                {analyticsState(analytics.isLoading, analytics.isError, a?.livestockListings) === 'loading' ? (
                  <div className="h-20 animate-pulse rounded-lg bg-subtle" />
                ) : analyticsState(analytics.isLoading, analytics.isError, a?.livestockListings) === 'error' ? (
                  <span className="text-danger">Tarixiy ma&apos;lumotni yuklab bo&apos;lmadi.</span>
                ) : analyticsState(analytics.isLoading, analytics.isError, a?.livestockListings) === 'empty' ? (
                  <span>Bu davrda yangi e&apos;lon yo&apos;q.</span>
                ) : (
                  <LineChart
                    points={toSeries(a?.livestockListings)}
                    height={150}
                    color={COLORS.amber}
                    ariaLabel="Kunlik yangi chorva e'lonlari"
                  />
                )}
              </div>
            </div>
          </div>
        </ChartCard>

        <ChartCard
          className="xl:col-span-7"
          title="Administrativ faollik"
          description={`Audit jurnalidagi harakatlar · ${rangeLabel}`}
          icon={<Activity className="h-[18px] w-[18px]" aria-hidden="true" />}
          state={analyticsState(analytics.isLoading, analytics.isError, a?.activity?.series)}
          errorMessage={analytics.error?.message}
          onRetry={() => analytics.refetch()}
        >
          <div className="space-y-4">
            <LineChart
              points={toSeries(a?.activity?.series)}
              color={COLORS.blue}
              ariaLabel="Kunlik administrativ harakatlar"
            />
            <ul className="flex flex-wrap gap-2" aria-label="Harakat turlari bo'yicha">
              {(a?.activity?.byAction ?? []).map((entry) => (
                <li
                  key={entry.action}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-subtle px-2.5 py-1 text-[11px] font-semibold text-[#3d4b43]"
                >
                  {ACTION_LABELS[entry.action] ?? entry.action}
                  <span className="tabular-nums text-primary">{formatNumber(entry.count)}</span>
                </li>
              ))}
              {a ? (
                <li className="inline-flex items-center gap-1.5 rounded-full bg-mint px-2.5 py-1 text-[11px] font-bold text-primary">
                  Jami
                  <span className="tabular-nums">{formatNumber(a.activity?.total ?? 0)}</span>
                </li>
              ) : null}
            </ul>
          </div>
        </ChartCard>

        <ChartCard
          className="xl:col-span-5"
          title="Provayder arizalari"
          description={`Kunlik yangi arizalar · ${rangeLabel}`}
          icon={<FileCheck2 className="h-[18px] w-[18px]" aria-hidden="true" />}
          state={analyticsState(analytics.isLoading, analytics.isError, a?.providerApplications)}
          errorMessage={analytics.error?.message}
          onRetry={() => analytics.refetch()}
        >
          <div className="space-y-4">
            <LineChart
              points={toSeries(a?.providerApplications)}
              color={COLORS.violet}
              ariaLabel="Kunlik provayder arizalari"
            />
            <div className="grid grid-cols-3 gap-2 text-center">
              <MiniStat label="Kutilmoqda" value={d.providerApplications.pending} tone="warning" />
              <MiniStat label="Tasdiqlangan" value={d.providerApplications.approved} tone="success" />
              <MiniStat label="Rad etilgan" value={d.providerApplications.rejected} tone="danger" />
            </div>
            <p className="text-[11px] text-muted-foreground">
              Yuqoridagi uchta ko&apos;rsatkich joriy holat; chiziq esa tanlangan davr
              bo&apos;yicha yaratilgan arizalarni ko&apos;rsatadi.
            </p>
          </div>
        </ChartCard>
      </section>

      <section aria-label="So'nggi harakatlar">
        <RecentActivityTable actions={d.recentActivity.actions} />
      </section>
    </div>
  );
}

function PageHeader({ today }: { today: string }) {
  return (
    <header className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link
            to="/"
            className="mb-2 inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground transition-colors hover:text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Asosiy sahifaga qaytish
          </Link>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
            Xush kelibsiz!
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            VetConnect boshqaruv markazi · {today}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-mint px-3 py-1 text-xs font-semibold text-primary">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            ADMIN
          </span>
          <AdminIdentity />
        </div>
      </div>

      <nav aria-label="Tezkor navigatsiya" className="flex flex-wrap gap-2">
        <QuickLink to="/admin/users" icon={Users}>Foydalanuvchilar</QuickLink>
        <QuickLink to="/admin/moderation" icon={ClipboardCheck}>Moderatsiya</QuickLink>
        <QuickLink to="/admin/activity-log" icon={History}>Faoliyat jurnali</QuickLink>
        <QuickLink to="/admin/settings" icon={ShieldCheck}>Sozlamalar</QuickLink>
      </nav>
    </header>
  );
}

function QuickLink({
  to,
  icon: Icon,
  children,
}: {
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#3d4b43] transition-colors hover:border-primary/30 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {children}
    </Link>
  );
}

function AdminIdentity() {
  // Read through the provider so the header always shows the live session.
  const user = useOptionalAuth()?.user;
  if (!user) return null;
  return (
    <p className="max-w-[240px] truncate text-[11.5px] font-medium text-muted-foreground">
      {`${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || 'Admin'} ·{' '}
      {(user.roles ?? []).join(' · ')}
    </p>
  );
}

function CurrentBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-line bg-subtle px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
      <Database className="h-3 w-3" aria-hidden="true" />
      Joriy
    </span>
  );
}

function MiniStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'success' | 'info' | 'warning' | 'danger' | 'neutral';
}) {
  const tones: Record<typeof tone, string> = {
    success: 'bg-success-soft text-success',
    info: 'bg-info-soft text-info',
    warning: 'bg-warning-soft text-warning',
    danger: 'bg-danger-soft text-danger',
    neutral: 'bg-subtle text-[#4c5a51]',
  };
  return (
    <div className={cn('rounded-xl px-2 py-2', tones[tone])}>
      <p className="text-lg font-extrabold tabular-nums leading-tight">{formatNumber(value)}</p>
      <p className="mt-0.5 text-[10px] font-semibold leading-tight opacity-80">{label}</p>
    </div>
  );
}

export default AdminDashboardPage;
