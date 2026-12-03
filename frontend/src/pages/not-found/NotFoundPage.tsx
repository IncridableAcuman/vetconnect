import { Link } from 'react-router-dom';
import { Button } from '@/shared/ui/button';

export function NotFoundPage() {
  return (
    <section className="container flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <p className="text-sm font-semibold uppercase tracking-wider text-primary">404</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
        Sahifa topilmadi
      </h1>
      <p className="mt-3 max-w-md text-muted-foreground">
        Siz qidirayotgan sahifa mavjud emas yoki ko&apos;chirilgan bo&apos;lishi mumkin.
      </p>
      <Button asChild className="mt-6">
        <Link to="/">Bosh sahifaga qaytish</Link>
      </Button>
    </section>
  );
}
