import React from 'react';
import { useNavigate, useMatch } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { cn } from '@/shared/lib/cn';
import { useI18n } from '@/shared/i18n';

interface AuthCardProps {
  children: React.ReactNode;
}

export function AuthCard({ children }: AuthCardProps) {
  const { t } = useI18n();
  const navigate = useNavigate();

  const isLoginPath = useMatch('/login');
  const isRegisterPath = useMatch('/register');

  const handleTabChange = (path: string) => {
    navigate(path, { replace: true });
  };

  return (
    <Card className="w-full max-w-[480px]">
      <CardHeader>
        <CardTitle>{isLoginPath ? t.auth.loginTitle : t.auth.registerTitle}</CardTitle>
        <CardDescription>{isLoginPath ? t.auth.loginDescription : t.auth.registerDescription}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="mb-6 rounded-lg border border-muted/50 p-1">
          <div className="flex">
            <button
              onClick={() => handleTabChange('/login')}
              className={cn(
                'flex-1 py-2.5 text-center text-sm font-medium transition-colors rounded-lg',
                isLoginPath
                  ? 'bg-primary text-white shadow'
                  : 'text-muted-foreground hover:text-primary'
              )}
            >
              {t.auth.tabsKirish}
            </button>
            <button
              onClick={() => handleTabChange('/register')}
              className={cn(
                'flex-1 py-2.5 text-center text-sm font-medium transition-colors rounded-lg',
                isRegisterPath
                  ? 'bg-primary text-white shadow'
                  : 'text-muted-foreground hover:text-primary'
              )}
            >
              {t.auth.tabsRegister}
            </button>
          </div>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}
