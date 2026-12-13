import { useState, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { DashboardSidebar } from './DashboardSidebar';
import { DashboardTopbar } from './DashboardTopbar';
import { MobileBottomNav } from './MobileBottomNav';

interface DashboardLayoutProps {
  /**
   * Optional explicit children. When used as a React Router layout route element
   * (recommended), children are rendered via `<Outlet />`.
   */
  children?: ReactNode;
}

/**
 * Persistent authenticated dashboard shell. Mounted once as a layout route; the
 * sidebar, topbar and mobile navigation are NOT recreated when navigating
 * between child routes — only the `<Outlet />` content changes. No public
 * navbar/footer inside. Responsive + mobile-safe (no horizontal overflow).
 */
export function DashboardLayout({ children }: DashboardLayoutProps) {
  // Wide screens get the full sidebar; laptop widths start as an icon rail so
  // the main column and contextual panel keep a comfortable width.
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 1366,
  );
  const { pathname } = useLocation();

  return (
    <div className="min-h-screen bg-surface text-ink">
      <a
        href="#dashboard-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary focus:shadow-lg focus:ring-2 focus:ring-ring"
      >
        Asosiy kontentga o‘tish
      </a>

      <div className="flex min-h-screen min-w-0">
        <DashboardSidebar
          collapsed={collapsed}
          onToggleCollapsed={() => setCollapsed((value) => !value)}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <DashboardTopbar />
          <main
            id="dashboard-main"
            className="min-w-0 flex-1 overflow-x-hidden px-4 pb-24 pt-4 sm:px-6 sm:pt-5 lg:px-8 lg:pb-10"
          >
            <div key={pathname} className="mx-auto w-full max-w-[1560px] animate-page-enter">
              {children ?? <Outlet />}
            </div>
          </main>
        </div>
      </div>

      <MobileBottomNav />
    </div>
  );
}
