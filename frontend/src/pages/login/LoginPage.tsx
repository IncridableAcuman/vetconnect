import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { AuthCard } from '@/features/auth-shared/ui/AuthCard';
import { LoginForm } from '@/features/auth-login/ui/LoginForm';
import { useI18n } from '@/shared/i18n';

function resolveRedirect(redirect: string | null): string {
  if (redirect && redirect.startsWith('/') && !redirect.startsWith('//')) {
    return redirect;
  }
  return '/profile';
}

export function LoginPage() {
  const { status } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const target = resolveRedirect(searchParams.get('redirect'));
  const { t } = useI18n();

  if (status === 'authenticated') {
    return <Navigate to={target} replace />;
  }

  return (
    <section className="container flex min-h-[70vh] items-center justify-center py-12">
      <AuthCard>
        <LoginForm onSuccess={() => navigate(target, { replace: true })} />
        <p className="text-center text-sm text-muted-foreground">
          {t.auth.noAccount}{' '}
          <Link to="/register" className="font-medium text-primary hover:underline">
            {t.auth.registerButton}
          </Link>
        </p>
      </AuthCard>
    </section>
  );
}