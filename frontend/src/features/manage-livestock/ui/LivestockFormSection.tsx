import type { ComponentType, ReactNode } from 'react';

interface LivestockFormSectionProps {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  children: ReactNode;
}

/** Consistent white section card used by the listing creation workspace. */
export function LivestockFormSection({ icon: Icon, title, description, children }: LivestockFormSectionProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(13,43,29,0.04)]">
      <header className="flex items-start gap-3 border-b border-line/70 px-5 py-4 sm:px-6">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint text-primary ring-1 ring-primary/10">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold leading-tight text-ink">{title}</h2>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">{description}</p>
        </div>
      </header>
      <div className="space-y-5 px-5 py-5 sm:px-6">{children}</div>
    </section>
  );
}
