import React from 'react';
import { useNavigate, useMatch } from 'react-router-dom';
import { LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { BrandMark } from '@/shared/ui/brand-mark';
import { cn } from '@/shared/lib/cn';
import { useI18n } from '@/shared/i18n';

interface AuthCardProps {
  children: React.ReactNode;
}

export function AuthCard({ children }: AuthCardProps) {
  const { t } = useI18n();
  const navigate = useNavigate();

  const isLoginPath = !!useMatch('/login');
  const isRegisterPath = !!useMatch('/register');

  const handleTabChange = (path: string) => {
    navigate(path, { replace: true });
  };

  const tabClassName = (isActive: boolean) =>
    cn(
      'flex items-center justify-center gap-2.5 rounded-xl px-4 py-3.5 text-center text-base font-bold transition-all duration-300 ease-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2',
      isActive
        ? 'bg-gradient-to-r from-primary to-[#127a4a] text-white shadow-lg shadow-primary/30'
        : 'text-muted-foreground hover:bg-white/80 hover:text-primary',
    );

  return (
    <Card className="relative w-full max-w-[600px] animate-scale-in overflow-hidden rounded-[28px] border-primary/10 shadow-[0_32px_80px_-28px_rgba(13,43,29,0.4)]">
      {/* Premium gradient accent along the top edge */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-primary via-emerald-400 to-primary"
      />

      <CardHeader className="space-y-3 px-6 pb-0 pt-10 text-center sm:px-10 sm:pt-12">
        <div className="mx-auto mb-1 flex h-16 w-16 items-center justify-center rounded-[20px] bg-gradient-to-br from-primary to-[#0e5a36] text-white shadow-xl shadow-primary/30">
          <BrandMark className="h-9 w-9" />
        </div>
        <CardTitle className="text-[28px] font-extrabold leading-tight tracking-tight text-ink sm:text-[32px]">
          {isLoginPath ? t.auth.loginTitle : t.auth.registerTitle}
        </CardTitle>
        <CardDescription className="mx-auto max-w-sm text-base leading-relaxed">
          {isLoginPath ? t.auth.loginDescription : t.auth.registerDescription}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-7 px-6 pb-9 pt-8 sm:px-10 sm:pb-10">
        {/* Login / Register segmented switch */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-mint p-1.5">
          <button
            type="button"
            aria-pressed={Boolean(isLoginPath)}
            onClick={() => handleTabChange('/login')}
            className={tabClassName(Boolean(isLoginPath))}
          >
            <LogIn className="h-5 w-5 shrink-0" aria-hidden="true" />
            {t.auth.tabsKirish}
          </button>
          <button
            type="button"
            aria-pressed={Boolean(isRegisterPath)}
            onClick={() => handleTabChange('/register')}
            className={tabClassName(Boolean(isRegisterPath))}
          >
            <UserPlus className="h-5 w-5 shrink-0" aria-hidden="true" />
            {t.auth.tabsRegister}
          </button>
        </div>

        <div className="space-y-6">{children}</div>

        <div className="flex items-center justify-center gap-2 border-t border-line pt-5 text-center text-[13px] font-medium text-muted-foreground">
          <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>{t.auth.securityText}</span>
        </div>
      </CardContent>
    </Card>
  );
}
