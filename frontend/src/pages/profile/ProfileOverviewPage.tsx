import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { fetchCurrentUser, userQueryKeys } from '@/entities/user/api';
import { hasRole } from '@/entities/user/model';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';

const ROLE_LABELS: Record<string, string> = {
  USER: 'Foydalanuvchi', PROVIDER: 'Provayder', ADMIN: 'Administrator',
};

/** `/profile/me` — personal profile overview (authenticated user's real data). */
export function ProfileOverviewPage() {
  const { user } = useAuth();
  const { data: profile } = useQuery({
    queryKey: userQueryKeys.current,
    queryFn: fetchCurrentUser,
    enabled: Boolean(user),
    initialData: user ?? undefined,
  });

  const current = profile ?? user;
  if (!current) return null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Mening profilim</h1>
        <p className="text-sm text-muted-foreground">Hisob ma'lumotlari.</p>
      </header>

      <Card>
        <CardHeader><CardTitle className="text-base">Shaxsiy ma'lumotlar</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <Row label="Ism" value={current.firstName} />
          <Row label="Familiya" value={current.lastName} />
          <Row label="Telefon" value={current.phoneNumber} />
          <Row label="Elektron pochta" value={current.email ?? '—'} />
          <Row label="Holat" value={current.accountStatus === 'ACTIVE' ? 'Faol' : 'Bloklangan'} />
          <div className="flex flex-wrap gap-2 pt-1">
            {current.roles.map((r) => <Badge key={r}>{ROLE_LABELS[r] ?? r}</Badge>)}
          </div>
          {hasRole(current, 'PROVIDER') ? <Badge>Provayder</Badge> : null}
        </CardContent>
      </Card>

      <Button asChild variant="outline"><Link to="/profile/edit">Tahrirlash</Link></Button>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-4 border-b pb-2 last:border-0"><span className="font-medium">{label}</span><span className="text-muted-foreground">{value}</span></div>;
}
