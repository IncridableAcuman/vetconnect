import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  CalendarDays,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';

const dateFormatter = new Intl.DateTimeFormat('uz-UZ', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/**
 * `/admin/profile` — read-only view of the authenticated admin identity.
 * Roles and privileges are intentionally not editable here.
 */
export function AdminProfilePage() {
  const { user } = useAuth();
  if (!user) return null;

  const initials = (
    `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}` || 'AD'
  ).toUpperCase();

  return (
    <div className="w-full space-y-5">
      <header className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
          Mening profilim
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Administrator identifikatsiyasi va akkaunt holati.
        </p>
      </header>

      <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(13,43,29,0.04)]">
        <div className="flex flex-wrap items-center gap-4 border-b border-line bg-gradient-to-r from-mint/70 to-white px-5 py-5 sm:px-6">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary text-xl font-extrabold text-white shadow-sm">
            {initials || 'AD'}
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-xl font-extrabold tracking-tight text-ink">
              {user.firstName} {user.lastName}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-muted-foreground">
              <BadgeCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {(user.roles ?? []).join(' · ')} ·{' '}
              {user.accountStatus === 'ACTIVE' ? 'Faol akkaunt' : 'Bloklangan akkaunt'}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2">
          <Detail icon={UserRound} label="To'liq ism" value={`${user.firstName} ${user.lastName}`.trim()} />
          <Detail icon={Phone} label="Telefon raqami" value={user.phoneNumber ?? '—'} />
          <Detail icon={Mail} label="Email" value={user.email ?? 'Kiritilmagan'} />
          <Detail
            icon={ShieldCheck}
            label="Rollar"
            value={(user.roles ?? []).join(' · ')}
          />
          <Detail
            icon={BadgeCheck}
            label="Akkaunt holati"
            value={user.accountStatus === 'ACTIVE' ? 'Faol' : 'Bloklangan'}
          />
          <Detail
            icon={CalendarDays}
            label="Ro'yxatdan o'tgan sana"
            value={user.createdAt ? dateFormatter.format(new Date(user.createdAt)) : '—'}
          />
        </dl>
      </section>

      <div className="flex flex-wrap gap-2">
        <Link
          to="/admin/settings"
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-[12px] font-semibold text-[#3d4b43] transition-colors hover:border-primary/30 hover:text-primary"
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Sozlamalar
        </Link>
        <Link
          to="/profile/edit"
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-[12px] font-semibold text-[#3d4b43] transition-colors hover:border-primary/30 hover:text-primary"
        >
          <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
          Profilni tahrirlash
        </Link>
      </div>

      <p className="rounded-xl border border-line bg-subtle px-4 py-3 text-[12px] text-muted-foreground">
        Rollar va administrator huquqlari bu sahifadan o&apos;zgartirilmaydi.
      </p>
    </div>
  );
}

function Detail({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0 bg-white px-5 py-4">
      <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-1 truncate text-[13.5px] font-semibold text-ink">{value}</dd>
    </div>
  );
}

export default AdminProfilePage;
