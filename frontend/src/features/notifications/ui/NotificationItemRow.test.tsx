import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import type { NotificationItem } from '@/entities/notification';
import { LanguageProvider } from '@/shared/i18n/LanguageProvider';
import { renderWithProviders } from '@/shared/lib/test-utils';
import { NotificationItemRow } from './NotificationItemRow';

function item(actionUrl: string | null, isRead = false): NotificationItem {
  return {
    id: 11,
    type: 'TYPE',
    category: 'CATEGORY',
    title: 'Server title',
    message: 'Message body',
    relatedEntityType: null,
    relatedEntityId: null,
    actionUrl,
    isRead,
    readAt: isRead ? '2026-12-20T08:00:00Z' : null,
    createdAt: '2026-12-20T08:00:00Z',
  };
}

function renderRow(actionUrl: string | null, onMarkRead = vi.fn()) {
  renderWithProviders(
    <LanguageProvider>
      <Routes>
        <Route
          path="/"
          element={
            <NotificationItemRow item={item(actionUrl)} onMarkRead={onMarkRead} />
          }
        />
        <Route path="/profile" element={<div>profile destination</div>} />
      </Routes>
    </LanguageProvider>,
  );
  return onMarkRead;
}

describe('NotificationItemRow', () => {
  it('navigates to a safe internal action URL and marks unread items read', () => {
    const onMarkRead = renderRow('/profile');

    fireEvent.click(screen.getByRole('button', { name: 'Ochish' }));

    expect(screen.getByText('profile destination')).toBeInTheDocument();
    expect(onMarkRead).toHaveBeenCalledWith(11);
  });

  it.each([
    'https://evil.example/phish',
    'javascript:alert(1)',
    '//evil.example',
    '/\\evil.example',
  ])('never renders an open action for unsafe URL %s', (url) => {
    renderRow(url);

    expect(screen.queryByRole('button', { name: 'Ochish' })).not.toBeInTheDocument();
  });

  it('shows read state and hides the mark-read action for read items', () => {
    renderWithProviders(
      <LanguageProvider>
        <NotificationItemRow item={item(null, true)} onMarkRead={vi.fn()} />
      </LanguageProvider>,
    );

    expect(screen.getByText('O‘qilgan')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /O‘qilgan deb belgilash/ }))
      .not.toBeInTheDocument();
  });
});
