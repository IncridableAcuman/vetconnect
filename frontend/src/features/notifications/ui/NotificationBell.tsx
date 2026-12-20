import { Bell, CheckCheck, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '@/shared/i18n';
import { cn } from '@/shared/lib/cn';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationList,
  useUnreadNotificationCount,
} from '../model/useNotifications';
import { NotificationItemRow } from './NotificationItemRow';

const PREVIEW_SIZE = 5;

/**
 * Header notification bell with unread badge and dropdown preview. All data
 * comes from the authenticated notification API; the list is only requested
 * when the dropdown is opened. Loading, empty and error states are explicit.
 */
export function NotificationBell({ className }: { className?: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const unreadQuery = useUnreadNotificationCount();
  const listQuery = useNotificationList(0, PREVIEW_SIZE, open);
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const unreadCount = unreadQuery.data ?? 0;
  const items = listQuery.data?.items ?? [];

  useEffect(() => {
    if (!open) {
      return;
    }
    const handlePointerDown = (event: globalThis.MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={cn('relative shrink-0', className)}>
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={
          unreadCount > 0
            ? `${t.notifications.bellLabel} (${unreadCount})`
            : t.notifications.bellLabel
        }
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'relative inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          open
            ? 'border-primary/30 bg-mint text-primary'
            : 'border-line bg-white text-[#3d4b43] hover:border-primary/30 hover:text-primary',
        )}
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span
            data-testid="notification-badge"
            className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-none text-white"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={t.notifications.title}
          className="absolute right-0 top-full z-50 mt-2 w-[min(92vw,380px)] animate-fade-up overflow-hidden rounded-2xl border border-line bg-white shadow-[0_24px_48px_-24px_rgba(13,43,29,0.35)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <p className="text-sm font-bold text-ink">{t.notifications.title}</p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={unreadCount === 0 || markAllRead.isPending}
                onClick={() => markAllRead.mutate()}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-semibold text-primary transition-colors hover:bg-mint disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {markAllRead.isPending
                  ? t.notifications.markAllReadPending
                  : t.notifications.markAllRead}
              </button>
              <button
                type="button"
                aria-label={t.notifications.close}
                onClick={() => setOpen(false)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="max-h-[360px] overflow-y-auto p-2">
            {listQuery.isLoading ? (
              <p role="status" className="px-2 py-6 text-center text-[12.5px] text-muted-foreground">
                {t.notifications.loading}
              </p>
            ) : listQuery.isError ? (
              <div role="alert" className="px-2 py-5 text-center">
                <p className="text-[13px] font-semibold text-ink">{t.notifications.errorTitle}</p>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  {t.notifications.errorText}
                </p>
                <button
                  type="button"
                  onClick={() => void listQuery.refetch()}
                  className="mt-2 rounded-md px-3 py-1.5 text-[12px] font-semibold text-primary hover:bg-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t.notifications.retry}
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="px-2 py-6 text-center">
                <p className="text-[13px] font-semibold text-ink">
                  {t.notifications.emptyTitle}
                </p>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  {t.notifications.emptyText}
                </p>
              </div>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {items.map((item) => (
                  <li key={item.id}>
                    <NotificationItemRow
                      item={item}
                      compact
                      markReadPending={markRead.isPending}
                      onMarkRead={(id) => markRead.mutate(id)}
                      onNavigate={() => setOpen(false)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-line px-3 py-2 text-center">
            <Link
              to="/profile/notifications"
              onClick={() => setOpen(false)}
              className="inline-flex items-center justify-center rounded-md px-2 py-1 text-[12px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t.notifications.viewAll}
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
