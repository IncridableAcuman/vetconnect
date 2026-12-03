import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { RegisterForm } from '@/features/auth-register/ui/RegisterForm';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';

export function RegisterPage() {
  const { status } = useAuth();
  const navigate = useNavigate();

  if (status === 'authenticated') {
    return <Navigate to="/profile" replace />;
  }

  return (
    <section className="container flex min-h-[70vh] items-center justify-center py-12">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle>Ro‘yxatdan o‘tish</CardTitle>
          <CardDescription>
            Chorva egasi sifatida ro‘yxatdan o‘ting. Provayder maqomini keyinroq
            ariza orqali olishingiz mumkin.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <RegisterForm onSuccess={() => navigate('/profile', { replace: true })} />
          <p className="text-center text-sm text-muted-foreground">
            Hisobingiz bormi?{' '}
            <Link to="/login" className="font-medium text-primary hover:underline">
              Kirish
            </Link>
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
