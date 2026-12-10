import { lazy, Suspense } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
const AdminDashboardPage = lazy(() => import('@/pages/admin-dashboard').then(m => ({ default: m.AdminDashboardPage })));
const AdminVeterinariansPage = lazy(() => import('@/pages/admin-veterinarians').then(m => ({ default: m.AdminVeterinariansPage })));
const AdminLivestockPage = lazy(() => import('@/pages/admin-livestock').then(m => ({ default: m.AdminLivestockPage })));
const AdminPharmaciesPage = lazy(() => import('@/pages/admin-pharmacies').then(m => ({ default: m.AdminPharmaciesPage })));
const AdminUsersPage = lazy(() => import('@/pages/admin-users').then(m => ({ default: m.AdminUsersPage })));
const AdminProviderApplicationsPage = lazy(() => import('@/pages/admin-provider-applications').then(m => ({ default: m.AdminProviderApplicationsPage })));
const AdminModerationPage = lazy(() => import('@/pages/admin-moderation').then(m => ({ default: m.AdminModerationPage })));
const AdminActivityLogPage = lazy(() => import('@/pages/admin-activity-log').then(m => ({ default: m.AdminActivityLogPage })));
const AdminSettingsPage = lazy(() => import('@/pages/admin-settings').then(m => ({ default: m.AdminSettingsPage })));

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
import { AdminLayout } from '@/widgets/admin-layout';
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

      </Route>

      {/* ---------------- Admin dashboard (premium shell) ---------------- */}
      <Route element={<RequireAuth roles={['ADMIN']}><AdminLayout /></RequireAuth>}>
        <Route path="/admin" element={<Suspense fallback={<div className='p-6 text-sm text-muted-foreground'>Yuklanmoqda...</div>}><AdminDashboardPage /></Suspense>} />
        <Route path="/admin/veterinarians" element={<Suspense fallback={<div className='p-6 text-sm text-muted-foreground'>Yuklanmoqda...</div>}><AdminVeterinariansPage /></Suspense>} />
        <Route path="/admin/livestock" element={<Suspense fallback={<div className='p-6 text-sm text-muted-foreground'>Yuklanmoqda...</div>}><AdminLivestockPage /></Suspense>} />
        <Route path="/admin/pharmacies" element={<Suspense fallback={<div className='p-6 text-sm text-muted-foreground'>Yuklanmoqda...</div>}><AdminPharmaciesPage /></Suspense>} />
        <Route path="/admin/users" element={<Suspense fallback={<div className='p-6 text-sm text-muted-foreground'>Yuklanmoqda...</div>}><AdminUsersPage /></Suspense>} />
        <Route path="/admin/provider-applications" element={<Suspense fallback={<div className='p-6 text-sm text-muted-foreground'>Yuklanmoqda...</div>}><AdminProviderApplicationsPage /></Suspense>} />
        <Route path="/admin/moderation" element={<Suspense fallback={<div className='p-6 text-sm text-muted-foreground'>Yuklanmoqda...</div>}><AdminModerationPage /></Suspense>} />
        <Route path="/admin/activity-log" element={<Suspense fallback={<div className='p-6 text-sm text-muted-foreground'>Yuklanmoqda...</div>}><AdminActivityLogPage /></Suspense>} />
        <Route path="/admin/settings" element={<Suspense fallback={<div className='p-6 text-sm text-muted-foreground'>Yuklanmoqda...</div>}><AdminSettingsPage /></Suspense>} />
        {/* Unknown admin URLs stay inside the admin shell (no public 404 shell). */}
        <Route
          path="/admin/*"
          element={
            <div className="rounded-2xl border border-line bg-white px-6 py-16 text-center">
              <p className="text-sm font-semibold uppercase tracking-wider text-primary">404</p>
              <h2 className="mt-2 text-xl font-extrabold text-ink">Admin sahifasi topilmadi</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Bu manzil mavjud emas. Chap menyudan bo‘limni tanlang.
              </p>
              <Link to="/admin" className="mt-4 inline-flex text-sm font-semibold text-primary underline-offset-4 hover:underline">
                Boshqaruv paneliga qaytish
              </Link>
            </div>
          }
        />
      </Route>
    </Routes>
  );
}
