import { Lock, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';
import { LogoutButton } from '@/features/auth-logout/ui/LogoutButton';
import { useI18n } from '@/shared/i18n';
import { primaryRole } from '@/widgets/profile-dashboard';
import { SettingsCard } from './SettingsCard';
import { SettingsRow, SettingsValue } from './SettingsRow';

/**
 * Security section built only on data and actions the backend exposes: current
 * account status, role and logout. No password form, tokens or hashes are
 * displayed.
 */
export function SecuritySettings() {
  const { t } = useI18n();
  const { user } = useAuth();
  const copy = t.settings.security;

  if (!user) {
    return null;
  }

  const role = primaryRole(user);
  const roleLabel =
    role === 'ADMIN'
      ? t.settings.roles.admin
      : role === 'PROVIDER'
        ? t.settings.roles.provider
        : t.settings.roles.user;
  const isActive = user.accountStatus === 'ACTIVE';
  const StatusIcon = isActive ? ShieldCheck : ShieldAlert;

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <SettingsCard
        title={copy.accountTitle}
        description={copy.accountDescription}
        icon={ShieldCheck}
      >
        <div>
          <SettingsRow
            title={copy.statusLabel}
            value={
              <SettingsValue tone={isActive ? 'success' : 'danger'}>
                <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                {isActive ? t.settings.statuses.active : t.settings.statuses.blocked}
              </SettingsValue>
            }
          />
          <SettingsRow
            title={copy.roleLabel}
            value={<SettingsValue tone="neutral">{roleLabel}</SettingsValue>}
          />
        </div>

        <p className="mt-4 rounded-xl border border-line bg-subtle p-3 text-[11.5px] leading-relaxed text-[#4c5a51]">
          {copy.accountNote}
        </p>
      </SettingsCard>

      <SettingsCard
        title={copy.passwordTitle}
        description={copy.passwordDescription}
        icon={Lock}
        badge={<SettingsValue tone="muted">{t.settings.unavailable}</SettingsValue>}
      >
        <p className="rounded-xl border border-warning/20 bg-warning-soft/60 p-3.5 text-[12px] leading-relaxed text-[#7c4a11]">
          {copy.passwordUnavailable}
        </p>
      </SettingsCard>

      <SettingsCard
        title={copy.sessionTitle}
        description={copy.sessionNote}
        icon={LogOut}
        className="xl:col-span-2"
      >
        <div className="flex flex-col sm:flex-row sm:justify-end">
          <LogoutButton
            label={copy.logout}
            className="h-10 w-full shrink-0 justify-center gap-2 rounded-full border border-line px-4 text-[12.5px] font-semibold text-destructive hover:bg-danger-soft hover:text-danger sm:w-auto"
          />
        </div>
      </SettingsCard>
    </div>
  );
}
