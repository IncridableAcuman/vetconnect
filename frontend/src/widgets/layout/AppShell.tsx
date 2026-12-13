import { Outlet, useLocation } from 'react-router-dom';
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

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />
      <main className="flex-1 min-w-0">
        <div key={pathname} className="animate-page-enter">
          <Outlet />
        </div>
      </main>
      <Footer />
    </div>
  );
}
