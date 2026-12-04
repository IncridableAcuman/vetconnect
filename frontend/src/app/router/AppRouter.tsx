import { Route, Routes } from 'react-router-dom';
import { AdminVeterinariansPage } from '@/pages/admin-veterinarians';
import { HomePage } from '@/pages/home/HomePage';
import { LoginPage } from '@/pages/login/LoginPage';
import { NotFoundPage } from '@/pages/not-found/NotFoundPage';
import { ProfileEditPage } from '@/pages/profile/ProfileEditPage';
import { ProfilePage } from '@/pages/profile/ProfilePage';
import { ProviderApplicationPage } from '@/pages/provider-application/ProviderApplicationPage';
import { ProviderVeterinaryProfilePage } from '@/pages/provider-veterinary-profile';
import { ProviderVeterinaryProfileStatusPage } from '@/pages/provider-veterinary-profile-status';
import { RegisterPage } from '@/pages/register/RegisterPage';
import { VeterinarianDetailPage } from '@/pages/veterinarian-detail';
import { VeterinariansPage } from '@/pages/veterinarians';
import { AppShell } from '@/widgets/layout/AppShell';
import { RequireAuth } from './RequireAuth';

export function AppRouter() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Public veterinary directory — no authentication required */}
        <Route path="/veterinarians" element={<VeterinariansPage />} />
        <Route path="/veterinarians/:id" element={<VeterinarianDetailPage />} />

        <Route
          path="/profile"
          element={
            <RequireAuth>
              <ProfilePage />
            </RequireAuth>
          }
        />
        <Route
          path="/profile/edit"
          element={
            <RequireAuth>
              <ProfileEditPage />
            </RequireAuth>
          }
        />
        <Route
          path="/provider-application"
          element={
            <RequireAuth>
              <ProviderApplicationPage />
            </RequireAuth>
          }
        />

        {/* PROVIDER veterinary profile management */}
        <Route
          path="/provider/veterinary-profile"
          element={
            <RequireAuth roles={['PROVIDER']}>
              <ProviderVeterinaryProfilePage />
            </RequireAuth>
          }
        />
        <Route
          path="/provider/veterinary-profile/status"
          element={
            <RequireAuth roles={['PROVIDER']}>
              <ProviderVeterinaryProfileStatusPage />
            </RequireAuth>
          }
        />

        {/* ADMIN veterinary moderation */}
        <Route
          path="/admin/veterinarians"
          element={
            <RequireAuth roles={['ADMIN']}>
              <AdminVeterinariansPage />
            </RequireAuth>
          }
        />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AppShell>
  );
}
