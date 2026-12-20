import { CheckCheck } from 'lucide-react';
import { useState } from 'react';
import {
  NotificationItemRow,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationList,
} from '@/features/notifications';
import { useI18n } from '@/shared/i18n';
import { Button } from '@/shared/ui/button';

const PAGE_SIZE = 10;

/**
 * Full notification history for the authenticated user. Uses only the real
 * notification API; pagination, empty, loading and error states are explicit.
 */
export function NotificationsPage() {
  const { t } = useI18n();
  const [page, setPage] = useState(0);
  const listQuery = useNotificationList(page, PAGE_SIZE);
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const items = listQuery.data?.items ?? [];
  const totalPages = listQuery.data?.totalPages ?? 0;
  const hasUnread = items.some((item) => !item.isRead);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-ink">{t.notifications.pageTitle}</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {t.notifications.pageDescription}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={markAllRead.isPending || (!hasUnread && page === 0)}
          onClick={() => markAllRead.mutate()}
        >
          <CheckCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {markAllRead.isPending
            ? t.notifications.markAllReadPending
            : t.notifications.markAllRead}
        </Button>
      </div>

      <div className="mt-5">
        {listQuery.isLoading ? (
          <p role="status" className="rounded-2xl border border-line bg-white px-4 py-10 text-center text-sm text-muted-foreground">
            {t.notifications.loading}
          </p>
        ) : listQuery.isError ? (
          <div role="alert" className="rounded-2xl border border-line bg-white px-4 py-10 text-center">
            <p className="text-sm font-semibold text-ink">{t.notifications.errorTitle}</p>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {t.notifications.errorText}
            </p>
            <button
              type="button"
              onClick={() => void listQuery.refetch()}
              className="mt-3 rounded-md px-3 py-1.5 text-[13px] font-semibold text-primary hover:bg-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t.notifications.retry}
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-line bg-white px-4 py-10 text-center">
            <p className="text-sm font-semibold text-ink">{t.notifications.emptyTitle}</p>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {t.notifications.emptyText}
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <li key={item.id}>
                <NotificationItemRow
                  item={item}
                  markReadPending={markRead.isPending}
                  onMarkRead={(id) => markRead.mutate(id)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {totalPages > 1 ? (
        <div className="mt-5 flex items-center justify-between gap-3">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 0}
            onClick={() => setPage((value) => Math.max(0, value - 1))}
          >
            {t.notifications.previous}
          </Button>
          <p className="text-[12.5px] font-medium text-muted-foreground">
            {t.notifications.pageStatus} {page + 1} / {totalPages}
          </p>
          <Button
            variant="outline"
            size="sm"
            disabled={page + 1 >= totalPages}
            onClick={() => setPage((value) => value + 1)}
          >
            {t.notifications.next}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
