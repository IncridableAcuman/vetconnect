import { useAuth } from '@/app/providers/AuthProvider';
import { hasRole } from '@/entities/user/model';
import {
  ActivityOverview,
  DashboardLayout,
  ProfileStatusCard,
  QuickServiceCards,
  RecentListings,
  UsefulInformationCard,
  WelcomeHero,
} from '@/widgets/dashboard';
import {
  AdminPharmacyModeration,
  ProviderPharmacyDashboard,
  UserPharmaciesLink,
} from '@/widgets/pharmacy-dashboard';
import {
  AdminVeterinaryModeration,
  ProviderVeterinaryDashboard,
  UserVeterinariansLink,
} from '@/widgets/veterinary-dashboard';

export function ProfilePage() {
  const { user } = useAuth();

  if (!user) {
    return null;
  }

  const isProviderRole = hasRole(user, 'PROVIDER');
  const isAdmin = hasRole(user, 'ADMIN');

  return (
    <DashboardLayout>
      <h1 className="sr-only">Profil</h1>

      <div className="grid items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_316px]">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <WelcomeHero firstName={user.firstName} />
          <QuickServiceCards />
          <ActivityOverview />
          <RecentListings />
        </div>

        <aside
          aria-label="Hisob ma’lumotlari"
          className="min-w-0 space-y-4 sm:space-y-5"
        >
          {isProviderRole ? <ProviderVeterinaryDashboard /> : null}
          {isProviderRole ? <ProviderPharmacyDashboard /> : null}
          {isAdmin ? <AdminVeterinaryModeration /> : null}
          {isAdmin ? <AdminPharmacyModeration /> : null}
          {!isProviderRole && !isAdmin ? <UserVeterinariansLink /> : null}
          {!isProviderRole && !isAdmin ? <UserPharmaciesLink /> : null}
          <ProfileStatusCard user={user} />
          <UsefulInformationCard />
        </aside>
      </div>
    </DashboardLayout>
  );
}
