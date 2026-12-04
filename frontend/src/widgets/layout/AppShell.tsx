import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

interface AppShellProps {
  children: ReactNode;
}

/**
 * Public website shell (Navbar + Footer). Authenticated dashboard sections
 * render inside the persistent `DashboardLayout`, so the public navbar/footer
 * are suppressed for dashboard routes. No duplicate navigation.
 */
export function AppShell({ children }: AppShellProps) {
  const { pathname } = useLocation();
  const isDashboard = isDashboardPath(pathname);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {isDashboard ? null : <Navbar />}
      {isDashboard ? (
        <div className="flex-1 min-w-0">{children}</div>
      ) : (
        <main className="flex-1 min-w-0">{children}</main>
      )}
      {isDashboard ? null : <Footer />}
    </div>
  );
}

export function isDashboardPath(pathname: string): boolean {
  return (
    pathname === '/profile' ||
    pathname.startsWith('/profile/') ||
    pathname.startsWith('/provider/') ||
    pathname.startsWith('/admin/') ||
    pathname === '/provider-application' ||
    pathname === '/my/livestock' ||
    pathname.startsWith('/my/livestock/')
  );
}
