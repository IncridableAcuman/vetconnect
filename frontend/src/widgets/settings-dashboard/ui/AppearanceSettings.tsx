import { Info, Monitor, Moon, Palette, Sun } from 'lucide-react';
import { useI18n } from '@/shared/i18n';
import { cn } from '@/shared/lib/cn';
import { SettingsCard } from './SettingsCard';
import { SettingsValue } from './SettingsRow';

/**
 * Appearance section. The app only ships a complete light theme: there is no
 * `.dark` token set, so dark/system are described as unavailable instead of
 * being offered as switches that would not change anything.
 */
export function AppearanceSettings() {
  const { t } = useI18n();
  const copy = t.settings.appearance;

  const options = [
    {
      key: 'light',
      icon: Sun,
      title: copy.lightTitle,
      description: copy.lightDescription,
      available: true,
    },
    {
      key: 'dark',
      icon: Moon,
      title: copy.darkTitle,
      description: copy.darkDescription,
      available: false,
    },
    {
      key: 'system',
      icon: Monitor,
      title: copy.systemTitle,
      description: copy.systemDescription,
      available: false,
    },
  ] as const;

  return (
    <SettingsCard
      title={copy.optionsTitle}
      description={copy.optionsDescription}
      icon={Palette}
      badge={<SettingsValue tone="success">{t.settings.active}</SettingsValue>}
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <ul aria-label={copy.optionsLabel} className="grid gap-2.5 sm:grid-cols-3">
          {options.map((option) => {
            const Icon = option.icon;
            return (
              <li
                key={option.key}
                className={cn(
                  'flex h-full flex-col rounded-xl border p-4',
                  option.available
                    ? 'border-primary/30 bg-mint/60'
                    : 'border-dashed border-line bg-subtle',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'flex h-8 w-8 items-center justify-center rounded-lg bg-white ring-1',
                      option.available
                        ? 'text-primary ring-primary/15'
                        : 'text-muted-foreground ring-line',
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  {option.available ? (
                    <SettingsValue tone="success">{t.settings.active}</SettingsValue>
                  ) : (
                    <span className="rounded-full border border-line bg-white px-2 py-0.5 text-[10.5px] font-semibold text-muted-foreground">
                      {t.settings.unavailable}
                    </span>
                  )}
                </div>
                <p className="mt-3 text-[13px] font-bold text-ink">{option.title}</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                  {option.description}
                </p>
              </li>
            );
          })}
        </ul>

        <div className="rounded-xl border border-warning/20 bg-warning-soft/60 p-3.5">
          <p className="flex items-center gap-2 text-[12px] font-bold text-warning">
            <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
            {copy.noticeTitle}
          </p>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#7c4a11]">
            {copy.noticeText}
          </p>
        </div>
      </div>
    </SettingsCard>
  );
}
