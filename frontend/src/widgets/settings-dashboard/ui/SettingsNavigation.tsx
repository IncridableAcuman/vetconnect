import { Link } from 'react-router-dom';
import { useI18n } from '@/shared/i18n';
import { cn } from '@/shared/lib/cn';
import {
  SETTINGS_TABS,
  settingsTabHref,
  type SettingsTabKey,
} from '../model/settings';

interface SettingsNavigationProps {
  activeTab: SettingsTabKey;
}

/**
 * Settings sidebar: a real link list, so deep links, browser history and
 * keyboard navigation work natively. Collapses into a scrollable horizontal
 * strip below the `lg` breakpoint.
 */
export function SettingsNavigation({ activeTab }: SettingsNavigationProps) {
  const { t } = useI18n();
  const copy = t.settings;

  return (
    <nav
      aria-label={copy.navigationLabel}
      className="min-w-0 lg:sticky lg:top-[88px]"
    >
      <div className="rounded-2xl border border-line bg-white p-1.5 shadow-[0_1px_2px_rgba(13,43,29,0.04)] lg:p-2">
        <p className="hidden px-3 pb-2 pt-1 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted-foreground lg:block">
          {copy.navigationHint}
        </p>

        <ul className="-mx-0.5 flex gap-1 overflow-x-auto px-0.5 pb-0.5 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0">
          {SETTINGS_TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = tab.key === activeTab;

            return (
              <li key={tab.key} className="shrink-0 lg:w-full">
                <Link
                  to={settingsTabHref(tab.key)}
                  aria-current={selected ? 'page' : undefined}
                  className={cn(
                    'flex h-10 items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 lg:h-auto lg:py-2.5',
                    selected
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-[#3d4b43] hover:bg-subtle hover:text-primary',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{copy.tabs[tab.key].label}</span>
                  {tab.comingSoon ? (
                    <span
                      aria-hidden="true"
                      className={cn(
                        'ml-auto hidden rounded-full px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide lg:inline-flex',
                        selected
                          ? 'bg-white/20 text-white'
                          : 'bg-subtle text-muted-foreground ring-1 ring-line',
                      )}
                    >
                      {copy.comingSoon}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
