import { ShieldCheck, Stethoscope, Pill, Store } from 'lucide-react';
import { Outlet } from 'react-router-dom';
import { useI18n } from '@/shared/i18n';
import { BrandMark } from '@/shared/ui/brand-mark';
import { Navbar } from './Navbar';

export function AuthLayout() {
  const { t } = useI18n();

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-gradient-to-br from-[#f2f8f3] via-white to-[#e9f3ec]">
      {/* Soft ambient blobs behind the auth card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-primary/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 bottom-0 h-80 w-80 rounded-full bg-emerald-300/20 blur-3xl"
      />
      <Navbar />

      <main className="relative flex flex-1 overflow-hidden">
        <div className="container flex flex-1 flex-col lg:flex-row lg:gap-16 lg:py-10">
          {/* Left Side: Hero Panel */}
          <div className="hidden min-w-0 flex-1 flex-col justify-center space-y-10 lg:flex">
            <div className="space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full bg-mint px-4 py-1.5 text-sm font-semibold text-primary">
                <BrandMark className="h-4 w-4" />
                {t.auth.heroBadge}
              </div>
              
              <h1 className="max-w-xl text-4xl font-extrabold leading-tight tracking-tight text-ink lg:text-5xl">
                {t.auth.heroHeadline}
              </h1>
              
              <p className="max-w-lg text-lg leading-relaxed text-[#3d4b43]/80">
                {t.auth.heroDescription}
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-mint text-primary shadow-sm">
                  <Stethoscope className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-bold text-ink">{t.auth.serviceVeterinarians}</h3>
                </div>
              </div>
              
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-mint text-primary shadow-sm">
                  <Pill className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-bold text-ink">{t.auth.servicePharmacies}</h3>
                </div>
              </div>
              
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-mint text-primary shadow-sm">
                  <Store className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-bold text-ink">{t.auth.serviceMarketplace}</h3>
                </div>
              </div>
            </div>

            <div className="relative aspect-[16/9] w-full max-w-2xl overflow-hidden rounded-[2rem] shadow-2xl shadow-primary/10">
              <img
                src="/images/hero-cattle.jpg"
                alt="Livestock scene"
                className="h-full w-full object-cover transition-transform duration-700 hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
            </div>
          </div>

          {/* Right Side: Auth Card */}
          <div className="flex min-w-0 flex-1 items-center justify-center py-10 lg:justify-end lg:py-0">
            <div className="w-full max-w-[600px]">
              <Outlet />
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Info Bar */}
      <footer className="border-t border-[#e8f0ea] bg-white py-6">
        <div className="container flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-2 text-sm text-[#3d4b43]/70">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <span>{t.auth.securityText}</span>
          </div>
          
          {/* Support info omitted if no verified contact details exist */}
        </div>
      </footer>
    </div>
  );
}
