import { Pencil, Settings } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { UserProfile } from '@/entities/user/model';
import { Button } from '@/shared/ui/button';
import { ProfileAvatar } from './ProfileAvatar';
import { ProfileIdentityCard } from './ProfileIdentityCard';

interface ProfileHeaderProps {
  user: UserProfile;
}

/** Prominent profile hero that uses the full dashboard content width. */
export function ProfileHeader({ user }: ProfileHeaderProps) {
  return (
    <section
      aria-labelledby="profile-hero-name"
      className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(13,43,29,0.04)]"
    >
      <div
        aria-hidden="true"
        className="h-20 bg-gradient-to-r from-mint via-[#e8f3ea] to-white sm:h-24"
      />

      <div className="flex flex-col gap-6 px-5 pb-5 sm:px-6 sm:pb-6 lg:flex-row lg:items-end lg:justify-between lg:px-8 lg:pb-7">
        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:gap-5">
          <ProfileAvatar
            firstName={user.firstName}
            lastName={user.lastName}
            size="xl"
            className="-mt-14 ring-4 ring-white sm:-mt-16"
          />
          <ProfileIdentityCard user={user} />
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:pb-1">
          <Button asChild className="rounded-full">
            <Link to="/profile/edit">
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Tahrirlash
            </Link>
          </Button>
          <Button asChild variant="outline" className="rounded-full">
            <Link to="/profile/settings">
              <Settings className="h-4 w-4" aria-hidden="true" />
              Sozlamalar
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
