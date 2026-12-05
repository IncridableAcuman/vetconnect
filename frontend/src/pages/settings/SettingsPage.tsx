import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { useI18n } from '@/shared/i18n';
import {
  AppearanceSettings,
  GeneralSettings,
  LanguageSettings,
  NotificationSettings,
  SecuritySettings,
  SettingsNavigation,
  SettingsPageHeader,
  SettingsSection,
  resolveSettingsTab,
} from '@/widgets/settings-dashboard';

/**
 * `/profile/settings` — full-width settings management dashboard.
 *
 * Renders inside the persistent `DashboardLayout`. Sections are selected by a
 * `?tab=` search param (no extra routes), so deep links, refresh and browser
 * back/forward work while the sidebar/topbar stay mounted. Only settings with
 * real persistence are interactive: language applies immediately through the
 * i18n provider; appearance, notifications and password change are presented
 * as clearly labelled unavailable states because the app has no support for
 * them yet.
 */
export function SettingsPage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const activeTab = resolveSettingsTab(searchParams.get('tab'));
  const tabCopy = t.settings.tabs[activeTab];

  if (!user) {
    return null;
  }

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <SettingsPageHeader
        showAutoSave={activeTab === 'general' || activeTab === 'language'}
      />

      <div className="grid items-start gap-4 lg:grid-cols-[232px_minmax(0,1fr)] xl:grid-cols-[264px_minmax(0,1fr)] xl:gap-5">
        <SettingsNavigation activeTab={activeTab} />

        <SettingsSection
          id={`settings-panel-${activeTab}`}
          title={tabCopy.label}
          description={tabCopy.description}
        >
          {activeTab === 'general' ? <GeneralSettings /> : null}
          {activeTab === 'appearance' ? <AppearanceSettings /> : null}
          {activeTab === 'language' ? <LanguageSettings /> : null}
          {activeTab === 'notifications' ? <NotificationSettings /> : null}
          {activeTab === 'security' ? <SecuritySettings /> : null}
        </SettingsSection>
      </div>
    </div>
  );
}
