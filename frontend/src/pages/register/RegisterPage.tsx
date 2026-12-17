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
    <section className="flex min-h-[70vh] w-full items-center justify-center px-4 py-6 lg:px-0 lg:py-8">
      <AuthCard>
        <RegisterForm onSuccess={() => navigate('/profile', { replace: true })} />
        <p className="text-center text-[15px] text-muted-foreground sm:text-base">
          {t.auth.hasAccount}{' '}
          <Link to="/login" className="font-bold text-primary underline-offset-4 hover:underline">
            {t.auth.loginButton}
          </Link>
        </p>
      </AuthCard>
    </section>
  );
}
