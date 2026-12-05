import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ShieldCheck, UserRound } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { fetchCurrentUser, userQueryKeys } from '@/entities/user/api';
import { displayName } from '@/entities/user/model';
import { ProfileEditForm } from '@/features/edit-profile';
import { Button } from '@/shared/ui/button';
import {
  EmptyProfileValue,
  ProfileInformationCard,
  ProfileInformationRow,
  ProfileNavigation,
  roleLabel,
  type ProfileTabKey,
} from '@/widgets/profile-dashboard';

/**
 * `/profile/edit` — personal information edit screen.
 *
 * Uses the authenticated `GET /users/me` profile for prefill (never hardcoded
 * data) and renders inside the persistent `DashboardLayout`. Profile tab
 * navigation stays consistent with `/profile/me`; the active section is
 * "Shaxsiy ma'lumotlar".
 */
export function ProfileEditPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const { data: profile } = useQuery({
    queryKey: userQueryKeys.current,
    queryFn: fetchCurrentUser,
    enabled: Boolean(user),
    initialData: user ?? undefined,
  });

  const current = profile ?? user;

  const handleTabChange = (tab: ProfileTabKey) => {
    navigate(tab === 'overview' ? '/profile/me' : `/profile/me?tab=${tab}`);
  };

  if (!current) {
    return (
      <div role="status" className="py-16 text-center text-sm text-muted-foreground">
        Yuklanmoqda…
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="text-[11.5px] font-medium text-muted-foreground">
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
              <li>
                <Link
                  to="/profile/me"
                  className="rounded hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Mening profilim
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="font-semibold text-[#41504a]">
                Tahrirlash
              </li>
            </ol>
          </nav>

          <h1 className="mt-1.5 text-[1.5rem] font-extrabold leading-tight tracking-tight text-ink sm:text-[1.75rem]">
            Profilni tahrirlash
          </h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted-foreground sm:text-sm">
            Shaxsiy ma’lumotlaringizni yangilang. O‘zgarishlar saqlangandan so‘ng
            darhol hisobingizda aks etadi.
          </p>
        </div>

        <Button
          asChild
          variant="outline"
          className="shrink-0 self-start rounded-full sm:self-auto"
        >
          <Link to="/profile/me">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Profilga qaytish
          </Link>
        </Button>
      </header>

      <ProfileNavigation activeTab="personal" onChange={handleTabChange} />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section
          aria-labelledby="profile-edit-heading"
          className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(13,43,29,0.04)] sm:p-6"
        >
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mint text-primary">
              <UserRound className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="profile-edit-heading"
                className="text-[15px] font-bold leading-tight tracking-tight text-ink"
              >
                Shaxsiy ma’lumotlar
              </h2>
              <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
                {displayName(current)} nomidagi hisob uchun asosiy ma’lumotlar
              </p>
            </div>
          </div>

          <div className="mt-5">
            <ProfileEditForm profile={current} />
          </div>
        </section>

        <aside aria-label="Hisob ma’lumotlari" className="min-w-0 space-y-4">
          <ProfileInformationCard
            title="Hisob"
            description="Tahrirlanmaydigan hisob ma’lumotlari"
            icon={ShieldCheck}
          >
            <ProfileInformationRow
              label="Telefon raqami"
              value={current.phoneNumber}
              hint="Telefon raqamini o‘zgartirish hozircha mavjud emas."
            />
            <ProfileInformationRow label="Foydalanuvchi roli" value={roleLabel(current)} />
            <ProfileInformationRow
              label="Elektron pochta"
              value={current.email ?? <EmptyProfileValue />}
            />
          </ProfileInformationCard>

          <p className="rounded-2xl border border-line bg-subtle p-4 text-[12px] leading-relaxed text-[#4c5a51]">
            Ism, familiya va elektron pochta manzili serverda tekshiriladi. Band
            elektron pochta kiritilsa, saqlash rad etiladi va xabar ko‘rsatiladi.
          </p>
        </aside>
      </div>
    </div>
  );
}
