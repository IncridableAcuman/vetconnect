import { CheckCircle2, Mail, Phone, ShieldCheck, XCircle } from 'lucide-react';
import { displayName, type UserProfile } from '@/entities/user/model';
import { cn } from '@/shared/lib/cn';
import {
  ACCOUNT_STATUS_LABELS,
  roleLabel,
} from '../model/profile';

interface ProfileIdentityCardProps {
  user: UserProfile;
}

/** Name, role, account status and contact details for the profile hero. */
export function ProfileIdentityCard({ user }: ProfileIdentityCardProps) {
  const isActive = user.accountStatus === 'ACTIVE';
  const StatusIcon = isActive ? CheckCircle2 : XCircle;

  return (
    <div className="min-w-0">
      <h2
        id="profile-hero-name"
        className="break-words text-[1.5rem] font-extrabold leading-tight tracking-tight text-ink sm:text-[1.75rem]"
      >
        {displayName(user)}
      </h2>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-mint px-2.5 py-1 text-[11.5px] font-semibold text-primary">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {roleLabel(user)}
        </span>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold',
            isActive
              ? 'bg-success-soft text-success'
              : 'bg-danger-soft text-danger',
          )}
        >
          <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {isActive ? 'Faol hisob' : `${ACCOUNT_STATUS_LABELS[user.accountStatus]} hisob`}
        </span>
      </div>

      <dl className="mt-4 flex flex-col gap-2 text-[13px] text-[#41504a] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6">
        <div className="flex min-w-0 items-center gap-2">
          <dt className="sr-only">Telefon raqami</dt>
          <Phone className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <dd className="truncate">
            <a
              href={`tel:${user.phoneNumber}`}
              className="rounded font-medium hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {user.phoneNumber}
            </a>
          </dd>
        </div>

        {user.email ? (
          <div className="flex min-w-0 items-center gap-2">
            <dt className="sr-only">Elektron pochta</dt>
            <Mail className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <dd className="truncate">
              <a
                href={`mailto:${user.email}`}
                className="rounded font-medium hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {user.email}
              </a>
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}
