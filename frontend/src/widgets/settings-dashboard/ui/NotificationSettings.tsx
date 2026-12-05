import { Bell, BellOff } from 'lucide-react';
import { useI18n } from '@/shared/i18n';
import { SettingsCard } from './SettingsCard';
import { SettingsValue } from './SettingsRow';

/**
 * Notification section. No notification preferences API or persistence exists
 * in the backend, so this renders a clearly labelled unavailable state with no
 * switches that would pretend to save anything.
 */
export function NotificationSettings() {
  const { t } = useI18n();
  const copy = t.settings.notifications;

  return (
    <SettingsCard
      title={copy.unavailableTitle}
      description={copy.description}
      icon={Bell}
      badge={<SettingsValue tone="muted">{t.settings.unavailable}</SettingsValue>}
    >
      <div className="flex items-start gap-3 rounded-xl border border-line bg-subtle p-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning">
          <BellOff className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          {copy.unavailableText}
        </p>
      </div>

      <p className="mt-4 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-muted-foreground">
        {copy.plannedTitle}
      </p>
      <ul className="mt-2 grid gap-2 sm:grid-cols-3">
        {copy.planned.map((item) => (
          <li
            key={item.title}
            className="rounded-xl border border-dashed border-line bg-white/60 p-3"
          >
            <p className="text-[12.5px] font-semibold text-[#41504a]">{item.title}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
              {item.description}
            </p>
            <span className="mt-2 inline-flex rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold text-muted-foreground ring-1 ring-line">
              {t.settings.comingSoon}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">
        {copy.note}
      </p>
    </SettingsCard>
  );
}
