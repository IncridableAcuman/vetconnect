import { lazy, Suspense, type ReactNode } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import {
  CardGridSkeleton,
  DashboardSkeleton,
  DetailPageSkeleton,
  PageLoader,
} from '@/shared/ui/loading';

function AdminPageSuspense({ children }: { children: ReactNode }) {
  return <Suspense fallback={<DashboardSkeleton />}>{children}</Suspense>;
}
function PublicListSuspense({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="container py-10">
          <CardGridSkeleton />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
function PublicDetailSuspense({ children }: { children: ReactNode }) {
  return <Suspense fallback={<DetailPageSkeleton />}>{children}</Suspense>;
}
function AuthPageSuspense({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
}
function DashboardPageSuspense({ children }: { children: ReactNode }) {
  return <Suspense fallback={<DashboardSkeleton />}>{children}</Suspense>;
}

const AdminDashboardPage = lazy(() => import('@/pages/admin-dashboard').then(m => ({ default: m.AdminDashboardPage })));
const AdminVeterinariansPage = lazy(() => import('@/pages/admin-veterinarians').then(m => ({ default: m.AdminVeterinariansPage })));
const AdminLivestockPage = lazy(() => import('@/pages/admin-livestock').then(m => ({ default: m.AdminLivestockPage })));
const AdminPharmaciesPage = lazy(() => import('@/pages/admin-pharmacies').then(m => ({ default: m.AdminPharmaciesPage })));
const AdminUsersPage = lazy(() => import('@/pages/admin-users').then(m => ({ default: m.AdminUsersPage })));
const AdminProviderApplicationsPage = lazy(() => import('@/pages/admin-provider-applications').then(m => ({ default: m.AdminProviderApplicationsPage })));
const AdminModerationPage = lazy(() => import('@/pages/admin-moderation').then(m => ({ default: m.AdminModerationPage })));
const AdminActivityLogPage = lazy(() => import('@/pages/admin-activity-log').then(m => ({ default: m.AdminActivityLogPage })));
const AdminSettingsPage = lazy(() => import('@/pages/admin-settings').then(m => ({ default: m.AdminSettingsPage })));
const AdminProfilePage = lazy(() => import('@/pages/admin-profile').then(m => ({ default: m.AdminProfilePage })));

const VeterinariansPage = lazy(() => import('@/pages/veterinarians').then(m => ({ default: m.VeterinariansPage })));
const VeterinarianDetailPage = lazy(() => import('@/pages/veterinarian-detail').then(m => ({ default: m.VeterinarianDetailPage })));
const LivestockPage = lazy(() => import('@/pages/livestock').then(m => ({ default: m.LivestockPage })));
const LivestockDetailPage = lazy(() => import('@/pages/livestock-detail').then(m => ({ default: m.LivestockDetailPage })));
const PharmaciesPage = lazy(() => import('@/pages/pharmacies').then(m => ({ default: m.PharmaciesPage })));
const PharmacyDetailPage = lazy(() => import('@/pages/pharmacy-detail').then(m => ({ default: m.PharmacyDetailPage })));
const LoginPage = lazy(() => import('@/pages/login/LoginPage').then(m => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('@/pages/register/RegisterPage').then(m => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('@/pages/forgot-password').then(m => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('@/pages/reset-password').then(m => ({ default: m.ResetPasswordPage })));
const ProfilePage = lazy(() => import('@/pages/profile/ProfilePage').then(m => ({ default: m.ProfilePage })));
const ProfileOverviewPage = lazy(() => import('@/pages/profile/ProfileOverviewPage').then(m => ({ default: m.ProfileOverviewPage })));
const ProfileEditPage = lazy(() => import('@/pages/profile/ProfileEditPage').then(m => ({ default: m.ProfileEditPage })));
const MyLivestockPage = lazy(() => import('@/pages/my-livestock').then(m => ({ default: m.MyLivestockPage })));
const LivestockCreatePage = lazy(() => import('@/pages/my-livestock').then(m => ({ default: m.LivestockCreatePage })));
const LivestockOwnerViewPage = lazy(() => import('@/pages/my-livestock').then(m => ({ default: m.LivestockOwnerViewPage })));
const LivestockEditPage = lazy(() => import('@/pages/my-livestock').then(m => ({ default: m.LivestockEditPage })));
const ProviderApplicationPage = lazy(() => import('@/pages/provider-application/ProviderApplicationPage').then(m => ({ default: m.ProviderApplicationPage })));
const SettingsPage = lazy(() => import('@/pages/settings/SettingsPage').then(m => ({ default: m.SettingsPage })));
const ProviderVeterinaryProfilePage = lazy(() => import('@/pages/provider-veterinary-profile').then(m => ({ default: m.ProviderVeterinaryProfilePage })));
const ProviderVeterinaryProfileStatusPage = lazy(() => import('@/pages/provider-veterinary-profile-status').then(m => ({ default: m.ProviderVeterinaryProfileStatusPage })));
const ProviderPharmaciesPage = lazy(() => import('@/pages/provider-pharmacies').then(m => ({ default: m.ProviderPharmaciesPage })));
const NotificationsPage = lazy(() => import('@/pages/notifications').then(m => ({ default: m.NotificationsPage })));

import { HomePage } from '@/pages/home/HomePage';
import { NotFoundPage } from '@/pages/not-found/NotFoundPage';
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
        <Route path="/veterinarians" element={<PublicListSuspense><VeterinariansPage /></PublicListSuspense>} />
        <Route path="/veterinarians/:id" element={<PublicDetailSuspense><VeterinarianDetailPage /></PublicDetailSuspense>} />

        {/* Public livestock marketplace */}
        <Route path="/livestock" element={<PublicListSuspense><LivestockPage /></PublicListSuspense>} />
        <Route path="/livestock/:id" element={<PublicDetailSuspense><LivestockDetailPage /></PublicDetailSuspense>} />

        {/* Public pharmacy directory */}
        <Route path="/pharmacies" element={<PublicListSuspense><PharmaciesPage /></PublicListSuspense>} />
        <Route path="/pharmacies/:id" element={<PublicDetailSuspense><PharmacyDetailPage /></PublicDetailSuspense>} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* ---------------- Authentication routes (custom layout) ---------------- */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<AuthPageSuspense><LoginPage /></AuthPageSuspense>} />
        <Route path="/register" element={<AuthPageSuspense><RegisterPage /></AuthPageSuspense>} />
        <Route path="/forgot-password" element={<AuthPageSuspense><ForgotPasswordPage /></AuthPageSuspense>} />
        <Route path="/reset-password" element={<AuthPageSuspense><ResetPasswordPage /></AuthPageSuspense>} />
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
        <Route path="/profile" element={<DashboardPageSuspense><ProfilePage /></DashboardPageSuspense>} />

        {/* Personal profile */}
        <Route path="/profile/me" element={<DashboardPageSuspense><ProfileOverviewPage /></DashboardPageSuspense>} />
        <Route path="/profile/edit" element={<DashboardPageSuspense><ProfileEditPage /></DashboardPageSuspense>} />

        {/* My listings */}
        <Route
          path="/profile/listings"
          element={
            <RequireAuth roles={['USER', 'PROVIDER']}>
              <DashboardPageSuspense><MyLivestockPage /></DashboardPageSuspense>
            </RequireAuth>
          }
        />
        <Route
          path="/profile/listings/new"
          element={
            <RequireAuth roles={['USER', 'PROVIDER']}>
              <DashboardPageSuspense><LivestockCreatePage /></DashboardPageSuspense>
            </RequireAuth>
          }
        />
        <Route
          path="/profile/listings/:id"
          element={
            <RequireAuth roles={['USER', 'PROVIDER']}>
              <DashboardPageSuspense><LivestockOwnerViewPage /></DashboardPageSuspense>
            </RequireAuth>
          }
        />
        <Route
          path="/profile/listings/:id/edit"
          element={
            <RequireAuth roles={['USER', 'PROVIDER']}>
              <DashboardPageSuspense><LivestockEditPage /></DashboardPageSuspense>
            </RequireAuth>
          }
        />
        <Route
          path="/my/livestock"
          element={
            <RequireAuth roles={['USER', 'PROVIDER']}>
              <DashboardPageSuspense><MyLivestockPage /></DashboardPageSuspense>
            </RequireAuth>
          }
        />

        {/* Provider application */}
        <Route path="/profile/provider-application" element={<DashboardPageSuspense><ProviderApplicationPage /></DashboardPageSuspense>} />
        <Route path="/provider-application" element={<Navigate to="/profile/provider-application" replace />} />

        {/* Settings */}
        <Route path="/profile/settings" element={<DashboardPageSuspense><SettingsPage /></DashboardPageSuspense>} />

        {/* Notification history */}
        <Route path="/profile/notifications" element={<DashboardPageSuspense><NotificationsPage /></DashboardPageSuspense>} />

        {/* PROVIDER veterinary profile management */}
        <Route
          path="/provider/veterinary-profile"
          element={
            <RequireAuth roles={['PROVIDER']}>
              <DashboardPageSuspense><ProviderVeterinaryProfilePage /></DashboardPageSuspense>
            </RequireAuth>
          }
        />
        <Route
          path="/provider/veterinary-profile/status"
          element={
            <RequireAuth roles={['PROVIDER']}>
              <DashboardPageSuspense><ProviderVeterinaryProfileStatusPage /></DashboardPageSuspense>
            </RequireAuth>
          }
        />

        {/* PROVIDER pharmacy branch management */}
        <Route
          path="/provider/pharmacies"
          element={
            <RequireAuth roles={['PROVIDER']}>
              <DashboardPageSuspense><ProviderPharmaciesPage /></DashboardPageSuspense>
            </RequireAuth>
          }
        />

      </Route>

      {/* ---------------- Admin dashboard (premium shell) ---------------- */}
      <Route element={<RequireAuth roles={['ADMIN']}><AdminLayout /></RequireAuth>}>
        <Route path="/admin" element={<AdminPageSuspense><AdminDashboardPage /></AdminPageSuspense>} />
        <Route path="/admin/veterinarians" element={<AdminPageSuspense><AdminVeterinariansPage /></AdminPageSuspense>} />
        <Route path="/admin/livestock" element={<AdminPageSuspense><AdminLivestockPage /></AdminPageSuspense>} />
        <Route path="/admin/pharmacies" element={<AdminPageSuspense><AdminPharmaciesPage /></AdminPageSuspense>} />
        <Route path="/admin/users" element={<AdminPageSuspense><AdminUsersPage /></AdminPageSuspense>} />
        <Route path="/admin/provider-applications" element={<AdminPageSuspense><AdminProviderApplicationsPage /></AdminPageSuspense>} />
        <Route path="/admin/moderation" element={<AdminPageSuspense><AdminModerationPage /></AdminPageSuspense>} />
        <Route path="/admin/activity-log" element={<AdminPageSuspense><AdminActivityLogPage /></AdminPageSuspense>} />
        <Route path="/admin/settings" element={<AdminPageSuspense><AdminSettingsPage /></AdminPageSuspense>} />
        <Route path="/admin/profile" element={<AdminPageSuspense><AdminProfilePage /></AdminPageSuspense>} />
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
