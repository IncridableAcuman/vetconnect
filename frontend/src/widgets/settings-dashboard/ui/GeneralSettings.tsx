import {
  ArrowUpRight,
  Bell,
  Languages,
  Palette,
  Pencil,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  Link2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LANGUAGES, useI18n } from '@/shared/i18n';
import type { DashboardIcon } from '@/widgets/dashboard/model/navigation';
import { SettingsCard } from './SettingsCard';
import { SettingsRow, SettingsValue } from './SettingsRow';

interface ChangeLinkProps {
  to: string;
  label: string;
  children: ReactNode;
}

function ChangeLink({ to, label, children }: ChangeLinkProps) {
  return (
    <Link
      to={to}
      aria-label={label}
      className="inline-flex h-8 items-center gap-1 rounded-full border border-line bg-white px-3 text-[11.5px] font-semibold text-primary transition-colors hover:border-primary/30 hover:bg-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
    >
      {children}
      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  );
}

interface Shortcut {
  to: string;
  icon: DashboardIcon;
  title: string;
  hint: string;
}

/** General section: an honest overview of the preferences that really exist. */
export function GeneralSettings() {
  const { t, language } = useI18n();
  const copy = t.settings;
  const general = copy.general;

  const languageLabel =
    LANGUAGES.find((option) => option.code === language)?.label ?? '—';

  const shortcuts: Shortcut[] = [
    {
      to: '/profile/me',
      icon: UserRound,
      title: general.profileLink,
      hint: general.profileLinkHint,
    },
    {
      to: '/profile/edit',
      icon: Pencil,
      title: general.editLink,
      hint: general.editLinkHint,
    },
    {
      to: '/profile/settings?tab=security',
      icon: ShieldCheck,
      title: general.securityLink,
      hint: general.securityLinkHint,
    },
  ];

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <SettingsCard
        title={general.preferencesTitle}
        description={general.preferencesDescription}
        icon={SlidersHorizontal}
      >
        <div>
          <SettingsRow
            title={general.languageTitle}
            description={general.languageDescription}
            value={
              <SettingsValue>
                <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                {languageLabel}
              </SettingsValue>
            }
            action={
              <ChangeLink
                to="/profile/settings?tab=language"
                label={`${copy.change}: ${general.languageTitle}`}
              >
                {copy.change}
              </ChangeLink>
            }
          />

          <SettingsRow
            title={general.appearanceTitle}
            description={general.appearanceDescription}
            value={
              <SettingsValue tone="muted">
                <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                {general.appearanceValue}
              </SettingsValue>
            }
            action={
              <ChangeLink
                to="/profile/settings?tab=appearance"
                label={`${copy.change}: ${general.appearanceTitle}`}
              >
                {copy.change}
              </ChangeLink>
            }
          />

          <SettingsRow
            title={general.notificationsTitle}
            description={general.notificationsDescription}
            value={
              <SettingsValue tone="muted">
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                {general.notificationsValue}
              </SettingsValue>
            }
            action={
              <ChangeLink
                to="/profile/settings?tab=notifications"
                label={`${copy.change}: ${general.notificationsTitle}`}
              >
                {copy.change}
              </ChangeLink>
            }
          />
        </div>
      </SettingsCard>

      <SettingsCard
        title={general.shortcutsTitle}
        description={general.shortcutsDescription}
        icon={Link2}
      >
        <ul className="space-y-2">
          {shortcuts.map((shortcut) => {
            const Icon = shortcut.icon;
            return (
              <li key={shortcut.to}>
                <Link
                  to={shortcut.to}
                  className="group flex items-start gap-3 rounded-xl border border-line bg-subtle/60 p-3 transition-colors hover:border-primary/30 hover:bg-mint/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-primary ring-1 ring-line">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12.5px] font-semibold text-ink group-hover:text-primary">
                      {shortcut.title}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                      {shortcut.hint}
                    </span>
                  </span>
                  <ArrowUpRight
                    className="ml-auto h-4 w-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>

        <p className="mt-4 rounded-xl border border-line bg-subtle p-3 text-[11.5px] leading-relaxed text-[#4c5a51]">
          {general.profileNote}
        </p>
      </SettingsCard>
    </div>
  );
}
