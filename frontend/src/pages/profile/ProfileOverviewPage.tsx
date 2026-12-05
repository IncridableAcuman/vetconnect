import { useQuery } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { fetchCurrentUser, userQueryKeys } from '@/entities/user/api';
import { Button } from '@/shared/ui/button';
import {
  AccountSecurityCard,
  PROFILE_TABS,
  ProfileHeader,
  ProfileNavigation,
  ProfileOverview,
  ProfilePersonalInformation,
  type ProfileTabKey,
} from '@/widgets/profile-dashboard';

const TAB_PANEL_CLASS =
  'rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

/** Falls back to the overview tab for unknown/missing `?tab=` values. */
function resolveTab(value: string | null): ProfileTabKey {
  return PROFILE_TABS.some((tab) => tab.key === value)
    ? (value as ProfileTabKey)
    : 'overview';
}

/**
 * `/profile/me` — full-width profile management dashboard.
 *
 * Renders inside the persistent `DashboardLayout`; the three sections are local
 * tabs backed by a `?tab=` search param (no extra routes), so browser
 * back/forward and deep links work. Data comes exclusively from the
 * authenticated user's real `GET /users/me` profile — no user id is ever read
 * from the URL.
 */
export function ProfileOverviewPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveTab(searchParams.get('tab'));

  const handleTabChange = (tab: ProfileTabKey) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'overview') {
      next.delete('tab');
    } else {
      next.set('tab', tab);
    }
    setSearchParams(next);
  };

  const { data: profile } = useQuery({
    queryKey: userQueryKeys.current,
    queryFn: fetchCurrentUser,
    enabled: Boolean(user),
    initialData: user ?? undefined,
  });

  const current = profile ?? user;
  if (!current) {
    return null;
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
              <li aria-current="page" className="font-semibold text-[#41504a]">
                Mening profilim
              </li>
            </ol>
          </nav>

          <h1 className="mt-1.5 text-[1.5rem] font-extrabold leading-tight tracking-tight text-ink sm:text-[1.75rem]">
            Mening profilim
          </h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted-foreground sm:text-sm">
            Shaxsiy ma’lumotlaringiz va akkaunt sozlamalarini boshqaring.
          </p>
        </div>

        <Button asChild className="shrink-0 self-start rounded-full sm:self-auto">
          <Link to="/profile/edit">
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Tahrirlash
          </Link>
        </Button>
      </header>

      <ProfileHeader user={current} />

      <div className="space-y-4">
        <ProfileNavigation activeTab={activeTab} onChange={handleTabChange} />

        <section
          role="tabpanel"
          id="profile-panel-overview"
          aria-labelledby="profile-tab-overview"
          hidden={activeTab !== 'overview'}
          tabIndex={0}
          className={TAB_PANEL_CLASS}
        >
          <ProfileOverview user={current} />
        </section>

        <section
          role="tabpanel"
          id="profile-panel-personal"
          aria-labelledby="profile-tab-personal"
          hidden={activeTab !== 'personal'}
          tabIndex={0}
          className={TAB_PANEL_CLASS}
        >
          <ProfilePersonalInformation user={current} />
        </section>

        <section
          role="tabpanel"
          id="profile-panel-security"
          aria-labelledby="profile-tab-security"
          hidden={activeTab !== 'security'}
          tabIndex={0}
          className={TAB_PANEL_CLASS}
        >
          <AccountSecurityCard user={current} />
        </section>
      </div>
    </div>
  );
}
