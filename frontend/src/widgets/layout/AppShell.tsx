import { Outlet, useLocation } from 'react-router-dom';
import { useI18n } from '@/shared/i18n';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

/**
 * Public website layout (Navbar + Footer) mounted once as a React Router
 * layout route. Child routes render through `<Outlet />`, so navigating
 * between public pages keeps the navbar/footer in place. The authenticated
 * dashboard uses its own persistent `DashboardLayout`, so the public shell is
 * never rendered alongside the dashboard sidebar.
 */
export function AppShell() {
  const { pathname } = useLocation();
  const { t } = useI18n();

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
      >
        {t.nav.skipToContent}
      </a>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
        <div key={pathname} className="animate-page-enter">
          <Outlet />
        </div>
      </main>
      <Footer />
    </div>
  );
}
