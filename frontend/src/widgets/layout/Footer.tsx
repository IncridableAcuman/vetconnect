import { env } from '@/shared/lib/env';

export function Footer() {
  return (
    <footer className="border-t bg-muted/40 py-8">
      <div className="container flex flex-col items-start justify-between gap-4 text-sm text-muted-foreground sm:flex-row sm:items-center">
        <div>
          <p className="font-semibold text-foreground">{env.appName}</p>
          <p>O&apos;zbekiston chorvachilik va veterinariya xizmatlari platformasi</p>
        </div>
        <p>&copy; {new Date().getFullYear()} {env.appName}. Barcha huquqlar himoyalangan.</p>
      </div>
    </footer>
  );
}
