import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { AuthCard } from '@/features/auth-shared/ui/AuthCard';
import { RegisterForm } from '@/features/auth-register/ui/RegisterForm';
import { useI18n } from '@/shared/i18n';

export function RegisterPage() {
  const { status } = useAuth();
  const navigate = useNavigate();
  const { t } = useI18n();

  if (status === 'authenticated') {
    return <Navigate to="/profile" replace />;
  }

  return (
    <section className="container flex min-h-[70vh] items-center justify-center py-12">
      <AuthCard>
        <RegisterForm onSuccess={() => navigate('/profile', { replace: true })} />
        <p className="text-center text-sm text-muted-foreground">
          {t.auth.hasAccount}{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            {t.auth.loginButton}
          </Link>
        </p>
      </AuthCard>
    </section>
  );
}
