import { Info, Lock, LogOut, ShieldCheck } from 'lucide-react';
import type { UserProfile } from '@/entities/user/model';
import { LogoutButton } from '@/features/auth-logout/ui/LogoutButton';
import { roleLabel } from '../model/profile';
import { ProfileInformationCard, ProfileInformationRow } from './ProfileInformationCard';

interface AccountSecurityCardProps {
  user: UserProfile;
}

/**
 * Security tab. Password change is not implemented by the backend, so it is
 * presented as unavailable instead of a form that cannot work. Session
 * termination is the only security action the current API supports.
 */
export function AccountSecurityCard({ user }: AccountSecurityCardProps) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <ProfileInformationCard
        title="Akkaunt himoyasi"
        description="Hisobingizning joriy xavfsizlik holati"
        icon={ShieldCheck}
      >
        <ProfileInformationRow
          label="Hisob holati"
          value={
            user.accountStatus === 'ACTIVE' ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-[11.5px] font-semibold text-success">
                Faol
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-2.5 py-1 text-[11.5px] font-semibold text-danger">
                Bloklangan
              </span>
            )
          }
        />
        <ProfileInformationRow label="Rol" value={roleLabel(user)} />
        <p className="mt-4 rounded-xl border border-line bg-subtle p-3 text-[12px] leading-relaxed text-[#4c5a51]">
          Hisob holati va rol faqat administrator tomonidan o‘zgartiriladi.
        </p>
      </ProfileInformationCard>

      <section
        aria-labelledby="profile-security-password"
        className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(13,43,29,0.04)] sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning">
              <Lock className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="profile-security-password"
                className="text-[15px] font-bold leading-tight tracking-tight text-ink"
              >
                Parolni o‘zgartirish
              </h2>
              <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
                Joriy parolni yangilash imkoniyati
              </p>
            </div>
          </div>
          <span className="inline-flex items-center rounded-full border border-line bg-subtle px-2.5 py-1 text-[11px] font-semibold text-[#4c5a51]">
            Hozircha mavjud emas
          </span>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-warning-soft/70 p-3 text-[12.5px] leading-relaxed text-warning">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            Tizimda parolni o‘zgartirish xizmati hali joriy etilmagan. Parolni
            tiklash uchun qo‘llab-quvvatlash xizmatiga murojaat qiling.
          </p>
        </div>
      </section>

      <section
        aria-labelledby="profile-security-session"
        className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(13,43,29,0.04)] sm:p-6 lg:col-span-2"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mint text-primary">
              <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="profile-security-session"
                className="text-[15px] font-bold leading-tight tracking-tight text-ink"
              >
                Sessiyani yakunlash
              </h2>
              <p className="mt-1 max-w-xl text-[12.5px] leading-relaxed text-muted-foreground">
                Bu qurilmadagi sessiyani yopadi va sizni tizimdan chiqaradi.
                Hisob ma’lumotlaringiz saqlanib qoladi.
              </p>
            </div>
          </div>

          <LogoutButton className="h-10 shrink-0 justify-center gap-2 rounded-full border border-line px-4 text-[12.5px] font-semibold text-destructive hover:bg-danger-soft hover:text-danger" />
        </div>
      </section>
    </div>
  );
}
