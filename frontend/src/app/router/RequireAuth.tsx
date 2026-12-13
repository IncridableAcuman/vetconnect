import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import type { UserRole } from '@/entities/user/model';
import { PageLoader } from '@/shared/ui/loading';

interface RequireAuthProps {
  children: ReactNode;
  roles?: UserRole[];
}

export function RequireAuth({ children, roles }: RequireAuthProps) {
  const { status, ensureSession, user } = useAuth();
  const location = useLocation();
  const [checking, setChecking] = useState(status !== 'authenticated');

  useEffect(() => {
    let cancelled = false;

    if (status === 'authenticated') {
      setChecking(false);
    } else {
      setChecking(true);
      ensureSession().finally(() => {
        if (!cancelled) {
          setChecking(false);
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [ensureSession, status]);

  if (checking) {
    return (
      <div className="container py-10">
        <PageLoader />
      </div>
    );
  }

  if (status !== 'authenticated' || !user) {
    const redirect = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }

  if (roles && roles.length > 0 && !roles.some((role) => user.roles.includes(role))) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
