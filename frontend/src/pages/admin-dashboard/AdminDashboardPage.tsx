import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck, Users, Stethoscope, Store, PawPrint, AlertCircle, Clock, UserCheck, UserX, ShieldAlert, TrendingUp, Database } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { DashboardSkeleton } from '@/shared/ui/loading';
import { dashboardApi } from '@/entities/dashboard';
import type { AdminDashboardResponse } from '@/entities/dashboard';

const MODULES = [
  { to: '/admin/veterinarians', label: 'Veterinary', icon: Stethoscope },
  { to: '/admin/pharmacies', label: 'Pharmacies', icon: Store },
  { to: '/admin/livestock', label: 'Livestock', icon: PawPrint },
  { to: '/admin/users', label: 'Users', icon: Users },
] as const;

interface StatCardProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number | string;
  trend?: string;
  className?: string;
}

function StatCard({ icon: Icon, label, value, trend, className }: StatCardProps) {
  return (
    <div className={cn('rounded-2xl border border-line bg-white p-4', className)}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-bold text-ink">{value}</p>
        </div>
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-mint text-primary">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </span>
      </div>
      {trend && <p className="mt-2 text-xs text-emerald-600">{trend}</p>}
    </div>
  );
}

function RecentActivityTable({ actions }: { actions: AdminDashboardResponse['recentActivity']['actions'] }) {
  if (actions.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-white p-5 text-center">
        <p className="text-sm text-muted-foreground">Hozircha moderatsiya harakatlari yo'q.</p>
      </div>
    );
  }

  const getActionIcon = (actionType: string) => {
    switch (actionType) {
      case 'APPROVE': return <UserCheck className="h-4 w-4 text-emerald-600" />;
      case 'REJECT': return <UserX className="h-4 w-4 text-red-600" />;
      case 'BLOCK_USER': return <ShieldAlert className="h-4 w-4 text-amber-600" />;
      case 'UNBLOCK_USER': return <UserCheck className="h-4 w-4 text-blue-600" />;
      default: return <Clock className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getTargetTypeLabel = (targetType: string) => {
    switch (targetType) {
      case 'VETERINARIAN_PROFILE': return 'Veterinar profili';
      case 'PHARMACY_PROFILE': return 'Dorixona filiali';
      case 'LIVESTOCK_LISTING': return 'Mollik e\'loni';
      case 'USER': return 'Foydalanuvchi';
      case 'PROVIDER_APPLICATION': return 'Provayder arizasi';
      default: return targetType;
    }
  };

  const formatDate = (iso: string) => {
    const date = new Date(iso);
    return date.toLocaleString('uz-UZ', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="rounded-2xl border border-line bg-white overflow-hidden">
      <div className="border-b border-line px-4 py-3">
        <h3 className="text-sm font-semibold text-ink">So'nggi moderatsiya harakatlari</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-subtle/50 text-left text-muted-foreground">
              <th className="px-4 py-3 font-medium">Harakat</th>
              <th className="px-4 py-3 font-medium">Ob'yekt</th>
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
                    {getActionIcon(action.actionType)}
                    <span className="capitalize text-ink">{action.actionType.toLowerCase().replace('_', ' ')}</span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div>
                    <p className="text-ink">{getTargetTypeLabel(action.targetType)}</p>
                    <p className="text-xs text-muted-foreground font-mono">{action.targetId.slice(0, 8)}...</p>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{action.moderatorId.slice(0, 8)}...</td>
                <td className="px-4 py-3 max-w-xs truncate text-muted-foreground">{action.reason ?? '—'}</td>
                <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{formatDate(action.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
      <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
      <h3 className="mt-3 text-lg font-semibold text-red-800">Ma'lumotlarni yuklashda xatolik</h3>
      <p className="mt-1 text-sm text-red-600">{message}</p>
      <button
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
      >
        Qayta urinib ko'rish
      </button>
    </div>
  );
}

export function AdminDashboardPage() {
  const { data, isLoading, isError, error, refetch } = useQuery<AdminDashboardResponse, Error>({
    queryKey: ['admin-dashboard'],
    queryFn: dashboardApi.getDashboard,
    retry: 1,
  });

  const today = new Date().toLocaleDateString('uz-UZ', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">Xush kelibsiz!</h1>
            <p className="mt-1 text-sm text-muted-foreground">VetConnect boshqaruv markazi. {today}</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-mint px-3 py-1 text-xs font-semibold text-primary">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            ADMIN
          </span>
        </header>
        <ErrorState message={error.message} onRetry={() => refetch()} />
      </div>
    );
  }

  const d = data!;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">Xush kelibsiz!</h1>
          <p className="mt-1 text-sm text-muted-foreground">VetConnect boshqaruv markazi. {today}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-mint px-3 py-1 text-xs font-semibold text-primary">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          ADMIN
        </span>
      </header>

      <section aria-label="Modullar" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MODULES.map((module) => {
          const Icon = module.icon;
          return (
            <Link
              key={module.to}
              to={module.to}
              className={cn(
                'group flex items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(13,43,29,0.04)] transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              )}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-mint text-primary">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-sm font-semibold text-ink">{module.label}</span>
            </Link>
          );
        })}
      </section>

      <section aria-label="Foydalanuvchilar statistikasi" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard icon={Users} label="Jami foydalanuvchilar" value={d.users.total} />
        <StatCard icon={UserCheck} label="Faol foydalanuvchilar" value={d.users.active} />
        <StatCard icon={UserCheck} label="USER roli" value={d.users.userRole} />
        <StatCard icon={ShieldCheck} label="PROVIDER roli" value={d.users.providerRole} />
        <StatCard icon={ShieldAlert} label="ADMIN roli" value={d.users.adminRole} />
        <StatCard icon={UserX} label="Bloklangan" value={d.users.blocked} />
      </section>

      <section aria-label="Moderatsiya statistikasi" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-line bg-white p-4">
          <h3 className="text-sm font-semibold text-ink">Veterinary</h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <StatCard icon={Clock} label="Kutilmoqda" value={d.veterinary.pending} className="p-3" />
            <StatCard icon={UserCheck} label="Tasdiqlangan" value={d.veterinary.approved} className="p-3" />
            <StatCard icon={UserX} label="Rad etilgan" value={d.veterinary.rejected} className="p-3" />
            <StatCard icon={Database} label="Jami" value={d.veterinary.total} className="p-3" />
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-white p-4">
          <h3 className="text-sm font-semibold text-ink">Pharmacy</h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <StatCard icon={Clock} label="Kutilmoqda" value={d.pharmacy.pending} className="p-3" />
            <StatCard icon={UserCheck} label="Tasdiqlangan" value={d.pharmacy.approved} className="p-3" />
            <StatCard icon={UserX} label="Rad etilgan" value={d.pharmacy.rejected} className="p-3" />
            <StatCard icon={Database} label="Jami" value={d.pharmacy.total} className="p-3" />
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-white p-4">
          <h3 className="text-sm font-semibold text-ink">Livestock</h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <StatCard icon={Clock} label="Kutilmoqda" value={d.livestock.pendingModeration} className="p-3" />
            <StatCard icon={UserCheck} label="Tasdiqlangan" value={d.livestock.approved} className="p-3" />
            <StatCard icon={TrendingUp} label="Sotildi" value={d.livestock.sold} className="p-3" />
            <StatCard icon={UserX} label="Rad etilgan" value={d.livestock.rejected} className="p-3" />
            <StatCard icon={Database} label="Jami" value={d.livestock.total} className="col-span-2 p-3" />
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-white p-4">
          <h3 className="text-sm font-semibold text-ink">Provayder arizalari</h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <StatCard icon={Clock} label="Kutilmoqda" value={d.providerApplications.pending} className="p-3" />
            <StatCard icon={UserCheck} label="Tasdiqlangan" value={d.providerApplications.approved} className="p-3" />
            <StatCard icon={UserX} label="Rad etilgan" value={d.providerApplications.rejected} className="p-3" />
            <StatCard icon={Database} label="Jami" value={d.providerApplications.total} className="p-3" />
          </div>
        </div>
      </section>

      <section aria-label="So'nggi harakatlar" className="mt-2">
        <RecentActivityTable actions={d.recentActivity.actions} />
      </section>
    </div>
  );
}

export default AdminDashboardPage;