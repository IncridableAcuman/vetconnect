import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminLivestockPage } from '@/pages/admin-livestock';
import { AdminPharmaciesPage } from '@/pages/admin-pharmacies';
import { AdminVeterinariansPage } from '@/pages/admin-veterinarians';
import { HomePage } from '@/pages/home/HomePage';
import { LoginPage } from '@/pages/login/LoginPage';
import { LivestockDetailPage } from '@/pages/livestock-detail';
import { LivestockPage } from '@/pages/livestock';
import {
  LivestockCreatePage,
  LivestockEditPage,
  LivestockOwnerViewPage,
  MyLivestockPage,
} from '@/pages/my-livestock';
import { NotFoundPage } from '@/pages/not-found/NotFoundPage';
import { PharmaciesPage } from '@/pages/pharmacies';
import { PharmacyDetailPage } from '@/pages/pharmacy-detail';
import { ProfileEditPage } from '@/pages/profile/ProfileEditPage';
import { ProfileOverviewPage } from '@/pages/profile/ProfileOverviewPage';
import { ProfilePage } from '@/pages/profile/ProfilePage';
import { ProviderApplicationPage } from '@/pages/provider-application/ProviderApplicationPage';
import { ProviderPharmaciesPage } from '@/pages/provider-pharmacies';
import { ProviderVeterinaryProfilePage } from '@/pages/provider-veterinary-profile';
import { ProviderVeterinaryProfileStatusPage } from '@/pages/provider-veterinary-profile-status';
import { RegisterPage } from '@/pages/register/RegisterPage';
import { SettingsPage } from '@/pages/settings/SettingsPage';
import { VeterinarianDetailPage } from '@/pages/veterinarian-detail';
import { VeterinariansPage } from '@/pages/veterinarians';
import { DashboardLayout } from '@/widgets/dashboard';
import { AppShell } from '@/widgets/layout/AppShell';
import { AuthLayout } from '@/widgets/layout/AuthLayout';
import { RequireAuth } from './RequireAuth';

/**
 * Route tree built from two persistent layout routes:
 *
 * - Public pages render inside `AppShell` (Navbar + `<Outlet />` + Footer).
 * - Authenticated dashboard pages render inside ONE `DashboardLayout`
 *   (`RequireAuth` + sidebar/topbar + `<Outlet />`). Navigating between
 *   dashboard sections swaps only the outlet content — the sidebar, topbar
 *   and mobile nav never unmount, and the public shell never wraps them.
 *
 * Backward-compatible aliases redirect to the canonical nested routes.
 */
export function AppRouter() {
  return (
    <Routes>
      {/* ---------------- Public routes (public shell) ---------------- */}
      <Route element={<AppShell />}>
        <Route path="/" element={<HomePage />} />

        {/* Public veterinary directory */}
        <Route path="/veterinarians" element={<VeterinariansPage />} />
        <Route path="/veterinarians/:id" element={<VeterinarianDetailPage />} />

        {/* Public livestock marketplace */}
        <Route path="/livestock" element={<LivestockPage />} />
        <Route path="/livestock/:id" element={<LivestockDetailPage />} />

        {/* Public pharmacy directory */}
        <Route path="/pharmacies" element={<PharmaciesPage />} />
        <Route path="/pharmacies/:id" element={<PharmacyDetailPage />} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* ---------------- Authentication routes (custom layout) ---------------- */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      {/* ---------------- Persistent authenticated dashboard ---------------- */}
      <Route
        element={
          <RequireAuth>
            <DashboardLayout />
          </RequireAuth>
        }
      >
        {/* Dashboard home */}
        <Route path="/profile" element={<ProfilePage />} />

        {/* Personal profile */}
        <Route path="/profile/me" element={<ProfileOverviewPage />} />
        <Route path="/profile/edit" element={<ProfileEditPage />} />

        {/* My listings */}
        <Route
          path="/profile/listings"
          element={
            <RequireAuth roles={['USER', 'PROVIDER']}>
              <MyLivestockPage />
            </RequireAuth>
          }
        />
        <Route
          path="/profile/listings/new"
          element={
            <RequireAuth roles={['USER', 'PROVIDER']}>
              <LivestockCreatePage />
            </RequireAuth>
          }
        />
        <Route
          path="/profile/listings/:id"
          element={
            <RequireAuth roles={['USER', 'PROVIDER']}>
              <LivestockOwnerViewPage />
            </RequireAuth>
          }
        />
        <Route
          path="/profile/listings/:id/edit"
          element={
            <RequireAuth roles={['USER', 'PROVIDER']}>
              <LivestockEditPage />
            </RequireAuth>
          }
        />
        <Route
          path="/my/livestock"
          element={
            <RequireAuth roles={['USER', 'PROVIDER']}>
              <MyLivestockPage />
            </RequireAuth>
          }
        />

        {/* Provider application */}
        <Route path="/profile/provider-application" element={<ProviderApplicationPage />} />
        <Route path="/provider-application" element={<Navigate to="/profile/provider-application" replace />} />

        {/* Settings */}
        <Route path="/profile/settings" element={<SettingsPage />} />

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

        {/* PROVIDER pharmacy branch management */}
        <Route
          path="/provider/pharmacies"
          element={
            <RequireAuth roles={['PROVIDER']}>
              <ProviderPharmaciesPage />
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

        {/* ADMIN livestock moderation */}
        <Route
          path="/admin/livestock"
          element={
            <RequireAuth roles={['ADMIN']}>
              <AdminLivestockPage />
            </RequireAuth>
          }
        />

        {/* ADMIN pharmacy moderation */}
        <Route
          path="/admin/pharmacies"
          element={
            <RequireAuth roles={['ADMIN']}>
              <AdminPharmaciesPage />
            </RequireAuth>
          }
        />
      </Route>
    </Routes>
  );
}
