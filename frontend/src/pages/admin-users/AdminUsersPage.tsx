import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ban,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  UserCheck,
  Users,
} from 'lucide-react';
import { dashboardApi } from '@/entities/dashboard';
import type { AdminDashboardResponse } from '@/entities/dashboard';
import { Button } from '@/shared/ui/button';

/**
 * `/admin/users` — user administration.
 *
 * The backend currently exposes only aggregate identity statistics
 * (`GET /api/v1/admin/dashboard`); it has no paginated user directory. Those
 * numbers are rendered here from the real endpoint, while the table area shows an
 * explicit "endpoint missing" state instead of fabricated rows.
 */
const PLANNED_COLUMNS = [
  'Foydalanuvchi',
  'Telefon',
  'Rol',
  'Holat',
  "Ro'yxatdan o'tgan sana",
  'Amallar',
] as const;

export function AdminUsersPage() {
  const { data, isLoading, isError, isFetching, refetch } = useQuery<
    AdminDashboardResponse,
    Error
  >({
    queryKey: ['admin-dashboard'],
    queryFn: dashboardApi.getDashboard,
    retry: 1,
  });

  return (
    <div className="w-full space-y-5">
      <header className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
          Foydalanuvchilar
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Platformada ro&apos;yxatdan o&apos;tgan foydalanuvchilarni boshqaring.
        </p>
      </header>

      {isLoading ? (
        <StatsSkeleton />
      ) : isError ? (
        <div
          role="alert"
          className="rounded-2xl border border-danger/20 bg-danger-soft px-6 py-10 text-center"
        >
          <AlertTriangle className="mx-auto h-8 w-8 text-danger" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-ink">
            Foydalanuvchilar statistikasini yuklab bo&apos;lmadi.
          </p>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            Server bilan aloqa uzildi yoki so&apos;rov rad etildi.
          </p>
          <Button variant="outline" className="mt-4" onClick={() => refetch()}>
            <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" /> Qayta urinish
          </Button>
        </div>
      ) : data ? (
        <section aria-label="Foydalanuvchilar statistikasi" className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard icon={Users} label="Jami foydalanuvchilar" value={data.users.total} />
            <StatCard icon={UserCheck} label="USER roli" value={data.users.userRole} />
            <StatCard icon={ShieldCheck} label="PROVIDER roli" value={data.users.providerRole} />
            <StatCard icon={ShieldAlert} label="ADMIN roli" value={data.users.adminRole} />
            <StatCard icon={Ban} label="Bloklangan" value={data.users.blocked} />
          </div>
          <p className="text-[11.5px] text-muted-foreground">
            Manba:{' '}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-ink ring-1 ring-line">
              GET /api/v1/admin/dashboard
            </code>{' '}
            {isFetching ? '· yangilanmoqda…' : null}
          </p>
        </section>
      ) : null}

      <section
        aria-labelledby="admin-users-table-heading"
        className="overflow-hidden rounded-2xl border border-line bg-white"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h2
              id="admin-users-table-heading"
              className="text-[15px] font-bold tracking-tight text-ink"
            >
              Foydalanuvchilar ro&apos;yxati
            </h2>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              Sahifalangan ro&apos;yxat backend endpointi bilan ishlaydi.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/25 bg-warning-soft px-2.5 py-1 text-[11px] font-semibold text-warning">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            Endpoint mavjud emas
          </span>
        </div>

        <div className="px-4 py-10 text-center sm:px-6">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-subtle text-muted-foreground">
            <Users className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-semibold text-ink">
            Foydalanuvchilar ro&apos;yxati hozircha ko&apos;rsatilmaydi.
          </p>
          <p className="mx-auto mt-1 max-w-xl text-[12.5px] leading-relaxed text-muted-foreground">
            Backendda foydalanuvchilar ro&apos;yxatini qaytaruvchi sahifalangan endpoint
            yo&apos;q. Shu sababli bu jadvalda soxta yozuvlar chiqarilmaydi — yuqoridagi
            ko&apos;rsatkichlar esa real statistikadir.
          </p>
          <p className="mt-4 text-[11.5px] text-muted-foreground">
            Kerakli API:{' '}
            <code className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[11px] text-ink ring-1 ring-line">
              GET /api/v1/admin/users?page=0&amp;size=20
            </code>
          </p>
          <ul className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
            {PLANNED_COLUMNS.map((column) => (
              <li
                key={column}
                className="rounded-full border border-line bg-subtle px-2.5 py-1 text-[11px] font-medium text-[#4c5a51]"
              >
                {column}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[12.5px] font-medium text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-ink">{value}</p>
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint text-primary">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
    </div>
  );
}

function StatsSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
      aria-hidden="true"
    >
      {Array.from({ length: 5 }).map((_, index) => (
        <div
          key={index}
          className="h-[92px] animate-pulse rounded-2xl border border-line bg-white"
        />
      ))}
    </div>
  );
}
