import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { LoginForm } from '@/features/auth-login/ui/LoginForm';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';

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

  if (status === 'authenticated') {
    return <Navigate to={target} replace />;
  }

  return (
    <section className="container flex min-h-[70vh] items-center justify-center py-12">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Hisobingizga kiring</CardTitle>
          <CardDescription>
            Telefon raqamingiz va parolingiz bilan VetConnect’ga kiring.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <LoginForm onSuccess={() => navigate(target, { replace: true })} />
          <p className="text-center text-sm text-muted-foreground">
            Hisobingiz yo‘qmi?{' '}
            <Link to="/register" className="font-medium text-primary hover:underline">
              Ro‘yxatdan o‘tish
            </Link>
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
