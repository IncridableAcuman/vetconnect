import {
  CalendarDays,
  CheckCircle2,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { displayName, type UserProfile } from '@/entities/user/model';
import { cn } from '@/shared/lib/cn';
import {
  ACCOUNT_STATUS_LABELS,
  formatProfileDate,
  roleLabel,
} from '../model/profile';
import { EmptyProfileValue, ProfileInformationCard, ProfileInformationRow } from './ProfileInformationCard';

interface ProfileOverviewProps {
  user: UserProfile;
}

function StatusValue({ user }: { user: UserProfile }) {
  const isActive = user.accountStatus === 'ACTIVE';
  const Icon = isActive ? CheckCircle2 : XCircle;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold',
        isActive ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {ACCOUNT_STATUS_LABELS[user.accountStatus]}
    </span>
  );
}

const editLinkClassName =
  'inline-flex h-8 items-center gap-1.5 rounded-full border border-input bg-background px-3 text-[12px] font-semibold text-ink transition-colors hover:bg-mint hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1';

/** Overview tab: grouped, non-duplicated snapshot of the authenticated account. */
export function ProfileOverview({ user }: ProfileOverviewProps) {
  const registeredAt = formatProfileDate(user.createdAt);

  return (
    <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
      <ProfileInformationCard
        title="Shaxsiy ma’lumotlar"
        description={`${displayName(user)} nomidagi hisob`}
        icon={UserRound}
        action={
          <Link to="/profile/edit" className={editLinkClassName}>
            Tahrirlash
          </Link>
        }
      >
        <ProfileInformationRow label="Ism" value={user.firstName} />
        <ProfileInformationRow label="Familiya" value={user.lastName} />
      </ProfileInformationCard>

      <ProfileInformationCard
        title="Aloqa ma’lumotlari"
        description="Hisobga bog‘langan aloqa kanallari"
        icon={Phone}
      >
        <ProfileInformationRow
          label="Telefon raqami"
          icon={Phone}
          value={user.phoneNumber}
        />
        <ProfileInformationRow
          label="Elektron pochta"
          icon={Mail}
          value={user.email ?? <EmptyProfileValue />}
        />
      </ProfileInformationCard>

      <ProfileInformationCard
        title="Hisob ma’lumotlari"
        description="Rol va hisob holati"
        icon={ShieldCheck}
        className="md:col-span-2 xl:col-span-1"
      >
        <ProfileInformationRow label="Foydalanuvchi roli" value={roleLabel(user)} />
        <ProfileInformationRow label="Akkaunt holati" value={<StatusValue user={user} />} />
        {registeredAt ? (
          <ProfileInformationRow
            label="Ro‘yxatdan o‘tgan sana"
            icon={CalendarDays}
            value={registeredAt}
          />
        ) : null}
      </ProfileInformationCard>
    </div>
  );
}

/** Personal information tab: all editable/read-only identity fields in one place. */
export function ProfilePersonalInformation({ user }: ProfileOverviewProps) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <ProfileInformationCard
        title="Shaxsiy ma’lumotlar"
        description="Ism va familiya profilni tahrirlashda o‘zgartiriladi"
        icon={UserRound}
        action={
          <Link to="/profile/edit" className={editLinkClassName}>
            Tahrirlash
          </Link>
        }
      >
        <ProfileInformationRow label="Ism" value={user.firstName} />
        <ProfileInformationRow label="Familiya" value={user.lastName} />
      </ProfileInformationCard>

      <ProfileInformationCard
        title="Aloqa ma’lumotlari"
        description="Hisobga bog‘langan aloqa ma’lumotlari"
        icon={Mail}
      >
        <ProfileInformationRow
          label="Telefon raqami"
          icon={Phone}
          value={user.phoneNumber}
          hint="Telefon raqamini o‘zgartirish hozircha mavjud emas."
        />
        <ProfileInformationRow
          label="Elektron pochta"
          icon={Mail}
          value={user.email ?? <EmptyProfileValue />}
        />
      </ProfileInformationCard>
    </div>
  );
}
