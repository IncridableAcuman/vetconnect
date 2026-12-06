import { Link } from 'react-router-dom';
import { ShieldCheck, Users, Stethoscope, Store, PawPrint, ClipboardList } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

const MODULES = [
  { to: '/admin/veterinarians', label: 'Veterinary', icon: Stethoscope },
  { to: '/admin/pharmacies', label: 'Pharmacies', icon: Store },
  { to: '/admin/livestock', label: 'Livestock', icon: PawPrint },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/moderation', label: 'Moderation', icon: ClipboardList },
] as const;

export function AdminDashboardPage() {
  const today = new Date().toLocaleDateString('uz-UZ', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Xush kelibsiz!
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            VetConnect boshqaruv markazi. {today}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-mint px-3 py-1 text-xs font-semibold text-primary">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          ADMIN
        </span>
      </header>

      <section aria-label="Modullar" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MODULES.map((module) => {
          const Icon = module.icon;
          return (
            <Link
              key={module.to}
              to={module.to}
              className={cn(
                'group flex items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(13,43,29,0.04)] transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              )}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-mint text-primary">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-sm font-semibold text-ink">{module.label}</span>
            </Link>
          );
        })}
      </section>

      <section
        aria-label="Statistika"
        className="rounded-2xl border border-line bg-white p-5"
      >
        <p className="text-sm text-muted-foreground">
          Umumiy statistika backend tomonidan hali taqdim etilmaydi. Ma’lumotlar
          ulangach, bu yerda avtomatik ko‘rinadi.
        </p>
      </section>
    </div>
  );
}

export default AdminDashboardPage;
