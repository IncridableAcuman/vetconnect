import { Check, Circle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { NotificationItem } from '@/entities/notification';
import { useI18n, type Language } from '@/shared/i18n';
import { cn } from '@/shared/lib/cn';
import { isSafeInternalRoute } from '../model/safeRoute';

export function localizedNotificationTitle(
  item: Pick<NotificationItem, 'type' | 'title'>,
  titles: Record<string, string>,
): string {
  return titles[item.type] ?? item.title;
}

function formatTime(iso: string, language: Language): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const locale = language === 'uz' ? 'uz-UZ' : language === 'ru' ? 'ru-RU' : 'en-GB';
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

interface NotificationItemRowProps {
  item: NotificationItem;
  compact?: boolean;
  onMarkRead: (id: number) => void;
  markReadPending?: boolean;
  onNavigate?: () => void;
}

/**
 * One notification row shared by the dropdown and the history page. Unread
 * state is conveyed by both a dot and text, never by colour alone.
 */
export function NotificationItemRow({
  item,
  compact = false,
  onMarkRead,
  markReadPending = false,
  onNavigate,
}: NotificationItemRowProps) {
  const { language, t } = useI18n();
  const navigate = useNavigate();
  const title = localizedNotificationTitle(item, t.notifications.typeTitles);
  const canOpen = isSafeInternalRoute(item.actionUrl);

  const handleOpen = () => {
    if (!item.isRead) {
      onMarkRead(item.id);
    }
    if (isSafeInternalRoute(item.actionUrl)) {
      onNavigate?.();
      navigate(item.actionUrl);
    }
  };

  return (
    <article
      data-testid="notification-item"
      data-read={item.isRead ? 'true' : 'false'}
      className={cn(
        'rounded-xl border px-3 py-2.5 transition-colors',
        item.isRead ? 'border-line bg-white' : 'border-primary/20 bg-mint/50',
        compact ? 'text-[12.5px]' : 'text-sm',
      )}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            'mt-1 flex h-4 w-4 shrink-0 items-center justify-center',
            item.isRead ? 'text-muted-foreground/50' : 'text-primary',
          )}
          aria-hidden="true"
        >
          <Circle className={cn('h-2.5 w-2.5', !item.isRead && 'fill-current')} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className={cn('truncate font-semibold text-ink', !item.isRead && 'text-primary')}>
              {title}
            </p>
            <span className="sr-only">
              {item.isRead ? t.notifications.readLabel : t.notifications.unreadLabel}
            </span>
          </div>
          <p className="mt-0.5 break-words text-[12px] leading-snug text-[#4c5a51]">
            {item.message}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <time className="text-[11px] text-muted-foreground" dateTime={item.createdAt}>
              {formatTime(item.createdAt, language)}
            </time>
            {canOpen ? (
              <button
                type="button"
                onClick={handleOpen}
                className="rounded-md text-[11.5px] font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t.notifications.open}
              </button>
            ) : null}
            {!item.isRead ? (
              <button
                type="button"
                disabled={markReadPending}
                onClick={() => onMarkRead(item.id)}
                className="inline-flex items-center gap-1 rounded-md text-[11.5px] font-semibold text-primary underline-offset-2 hover:underline disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Check className="h-3 w-3" aria-hidden="true" />
                {t.notifications.markRead}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}
