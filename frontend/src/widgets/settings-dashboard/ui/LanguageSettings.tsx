import { Check, Languages, MonitorSmartphone } from 'lucide-react';
import { useState } from 'react';
import { LANGUAGES, useI18n, type Language } from '@/shared/i18n';
import { cn } from '@/shared/lib/cn';
import { SettingsCard } from './SettingsCard';

/**
 * Language section backed by the app's real i18n provider: the choice applies
 * immediately, updates `<html lang>`/document metadata and persists in
 * localStorage under the existing `vetconnect:language` key.
 */
export function LanguageSettings() {
  const { t, language, setLanguage } = useI18n();
  const copy = t.settings.language;
  const [changed, setChanged] = useState<Language | null>(null);

  const handleChange = (next: Language) => {
    if (next === language) {
      return;
    }
    setLanguage(next);
    setChanged(next);
  };

  const currentLabel =
    LANGUAGES.find((option) => option.code === language)?.label ?? '—';
  const changedLabel = LANGUAGES.find((option) => option.code === changed)?.label;

  return (
    <SettingsCard
      title={copy.selectorTitle}
      description={copy.selectorDescription}
      icon={Languages}
      badge={
        <span className="inline-flex items-center rounded-full border border-line bg-subtle px-2.5 py-1 text-[11px] font-semibold text-[#4c5a51]">
          {currentLabel}
        </span>
      }
    >
      <p className="text-[12.5px] text-muted-foreground">
        {copy.currentLabel}:{' '}
        <span className="font-bold text-ink">{currentLabel}</span>
      </p>

      <div
        role="radiogroup"
        aria-label={copy.selectorLabel}
        className="mt-3 grid gap-2.5 sm:grid-cols-3"
      >
        {LANGUAGES.map((option) => {
          const selected = option.code === language;
          return (
            <label
              key={option.code}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1',
                selected
                  ? 'border-primary bg-mint/70'
                  : 'border-line bg-white hover:border-primary/30 hover:bg-subtle',
              )}
            >
              <input
                type="radio"
                name="settings-language"
                value={option.code}
                checked={selected}
                onChange={() => handleChange(option.code)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={cn(
                  'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2',
                  selected
                    ? 'border-primary bg-primary text-white'
                    : 'border-input bg-white',
                )}
              >
                {selected ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
              </span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-ink">
                    {option.label}
                  </span>
                  <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-muted-foreground ring-1 ring-line">
                    {option.short}
                  </span>
                </span>
              </span>
            </label>
          );
        })}
      </div>

      <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">
        {copy.persistedNote}
      </p>

      <div
        role="status"
        aria-live="polite"
        className="mt-2 min-h-[1rem] text-[11.5px] font-semibold text-success"
      >
        {changedLabel ? `${copy.statusChanged} ${changedLabel}` : ''}
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-info/15 bg-info-soft/60 p-3 text-[11.5px] leading-relaxed text-info">
        <MonitorSmartphone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>{copy.coverageNote}</p>
      </div>
    </SettingsCard>
  );
}
