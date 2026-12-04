import { Link } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { LogoutButton } from '@/features/auth-logout/ui/LogoutButton';
import { LANGUAGES, useI18n } from '@/shared/i18n';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Label } from '@/shared/ui/label';

/** `/profile/settings` — only functionality the backend already supports. */
export function SettingsPage() {
  const { user } = useAuth();
  const { language, setLanguage } = useI18n();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Sozlamalar</h1>
        <p className="text-sm text-muted-foreground">Hisob va interfeys sozlamalari.</p>
      </header>

      {/* Account information */}
      <Card>
        <CardHeader><CardTitle className="text-base">Hisob ma'lumotlari</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex justify-between gap-4 border-b pb-2"><span className="font-medium">Ism</span><span className="text-muted-foreground">{user?.firstName}</span></div>
          <div className="flex justify-between gap-4 border-b pb-2"><span className="font-medium">Familiya</span><span className="text-muted-foreground">{user?.lastName}</span></div>
          <div className="flex justify-between gap-4 border-b pb-2"><span className="font-medium">Telefon</span><span className="text-muted-foreground">{user?.phoneNumber}</span></div>
          <div className="flex justify-between gap-4 pb-2"><span className="font-medium">Elektron pochta</span><span className="text-muted-foreground">{user?.email ?? '—'}</span></div>
          <Button asChild variant="outline" size="sm"><Link to="/profile/edit">Ma'lumotlarni tahrirlash</Link></Button>
        </CardContent>
      </Card>

      {/* Language preference (already supported) */}
      <Card>
        <CardHeader><CardTitle className="text-base">Til</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <Label htmlFor="language-select">Interfeys tili</Label>
          <select
            id="language-select"
            className="flex h-10 w-full max-w-xs rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={language}
            onChange={(e) => setLanguage(e.target.value as typeof language)}
          >
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </CardContent>
      </Card>

      {/* Password change is NOT supported by the backend (see docs/SECURITY.md); no fake control. */}
      <Card>
        <CardHeader><CardTitle className="text-base">Parol</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Parolni o'zgartirish hozircha mavjud emas.
        </CardContent>
      </Card>

      {/* Session / logout */}
      <Card>
        <CardHeader><CardTitle className="text-base">Sessiya</CardTitle></CardHeader>
        <CardContent><LogoutButton /></CardContent>
      </Card>
    </div>
  );
}
