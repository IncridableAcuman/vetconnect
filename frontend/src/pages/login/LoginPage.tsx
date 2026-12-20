import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { AuthCard } from '@/features/auth-shared/ui/AuthCard';
import { LoginForm } from '@/features/auth-login/ui/LoginForm';
import { useI18n } from '@/shared/i18n';

function resolveRedirect(redirect: string | null): string {
  if (redirect
      && redirect.startsWith('/')
      && !redirect.startsWith('//')
      && !redirect.includes('\\')) {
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
    <section className="flex min-h-[70vh] w-full items-center justify-center px-4 py-6 lg:px-0 lg:py-8">
      <AuthCard>
        <LoginForm onSuccess={() => navigate(target, { replace: true })} />
        <p className="text-center text-[15px] text-muted-foreground sm:text-base">
          <Link
            to="/forgot-password"
            className="font-bold text-primary underline-offset-4 hover:underline"
          >
            {t.auth.forgotPasswordLink}
          </Link>
        </p>
        <p className="text-center text-[15px] text-muted-foreground sm:text-base">
          {t.auth.noAccount}{' '}
          <Link to="/register" className="font-bold text-primary underline-offset-4 hover:underline">
            {t.auth.registerButton}
          </Link>
        </p>
      </AuthCard>
    </section>
  );
}