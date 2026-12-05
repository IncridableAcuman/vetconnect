import { useRef } from 'react';
import { ShieldCheck, UserRound, LayoutDashboard } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import type { DashboardIcon } from '@/widgets/dashboard/model/navigation';

export type ProfileTabKey = 'overview' | 'personal' | 'security';

interface ProfileTab {
  key: ProfileTabKey;
  label: string;
  icon: DashboardIcon;
}

export const PROFILE_TABS: readonly ProfileTab[] = [
  { key: 'overview', label: 'Umumiy ma’lumotlar', icon: LayoutDashboard },
  { key: 'personal', label: 'Shaxsiy ma’lumotlar', icon: UserRound },
  { key: 'security', label: 'Akkaunt xavfsizligi', icon: ShieldCheck },
] as const;

interface ProfileNavigationProps {
  activeTab: ProfileTabKey;
  onChange: (tab: ProfileTabKey) => void;
}

/** Keyboard-operable tab list; local tabs need no extra routes or history entries. */
export function ProfileNavigation({ activeTab, onChange }: ProfileNavigationProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const lastIndex = PROFILE_TABS.length - 1;
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight') {
      nextIndex = index === lastIndex ? 0 : index + 1;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = index === 0 ? lastIndex : index - 1;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = lastIndex;
    }

    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    const nextTab = PROFILE_TABS[nextIndex];
    if (!nextTab) {
      return;
    }
    onChange(nextTab.key);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="-mx-1 overflow-x-auto pb-1">
      <div
        role="tablist"
        aria-label="Profil bo‘limlari"
        className="flex min-w-max gap-1 rounded-xl border border-line bg-white p-1 shadow-[0_1px_2px_rgba(13,43,29,0.04)]"
      >
        {PROFILE_TABS.map((tab, index) => {
          const Icon = tab.icon;
          const selected = tab.key === activeTab;

          return (
            <button
              key={tab.key}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`profile-tab-${tab.key}`}
              aria-selected={selected}
              aria-controls={`profile-panel-${tab.key}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.key)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cn(
                'inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
                selected
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-[#3d4b43] hover:bg-subtle hover:text-primary',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
