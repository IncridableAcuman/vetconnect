import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { pathname } = useLocation();
  // The dashboard brings its own sidebar, topbar and mobile navigation.
  const isDashboard = pathname === '/profile';

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {isDashboard ? null : <Navbar />}
      <main className="flex-1">{children}</main>
      {isDashboard ? null : <Footer />}
    </div>
  );
}
