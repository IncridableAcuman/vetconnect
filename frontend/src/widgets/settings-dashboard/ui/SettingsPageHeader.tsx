import { CheckCircle2, Settings, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '@/shared/i18n';
import { Button } from '@/shared/ui/button';

interface SettingsPageHeaderProps {
  /** Only sections with genuinely savable settings advertise autosave. */
  showAutoSave?: boolean;
}

/** Full-width settings page header with breadcrumb, title and autosave status. */
export function SettingsPageHeader({ showAutoSave = true }: SettingsPageHeaderProps) {
  const { t } = useI18n();
  const copy = t.settings;

  return (
    <header className="relative overflow-hidden rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(13,43,29,0.04)] sm:p-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-mint blur-3xl"
      />

      <div className="relative flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <nav
            aria-label="Breadcrumb"
            className="text-[11.5px] font-medium text-muted-foreground"
          >
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link
                  to="/"
                  className="rounded hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {copy.breadcrumbHome}
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                <Link
                  to="/profile"
                  className="rounded hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {copy.breadcrumbDashboard}
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="font-semibold text-[#41504a]">
                {copy.title}
              </li>
            </ol>
          </nav>

          <div className="mt-2 flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint text-primary ring-1 ring-primary/10 sm:h-11 sm:w-11">
              <Settings className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="text-[1.5rem] font-extrabold leading-tight tracking-tight text-ink sm:text-[1.75rem]">
                {copy.title}
              </h1>
              <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted-foreground sm:text-sm">
                {copy.description}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
          {showAutoSave ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#dcebdf] bg-mint/70 px-3 py-1.5 text-[11.5px] font-semibold text-primary">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {copy.autoSaved}
            </span>
          ) : null}

          <Button
            asChild
            variant="outline"
            className="h-9 rounded-full border-line bg-white px-3.5 text-[12.5px] font-semibold"
          >
            <Link to="/profile/me">
              <UserRound className="h-4 w-4" aria-hidden="true" />
              {copy.backToProfile}
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
