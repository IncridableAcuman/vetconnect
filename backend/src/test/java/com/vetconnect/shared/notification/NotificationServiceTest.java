package com.vetconnect.shared.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

class NotificationServiceTest {

    private static final UUID RECIPIENT = UUID.randomUUID();

    private NotificationRepository repository;
    private NotificationService service;

    @BeforeEach
    void setUp() {
        repository = mock(NotificationRepository.class);
        service = new NotificationService(repository);
    }

    @Test
    void clampSizeUsesDefaultAndMaximum() {
        assertThat(NotificationService.clampSize(0)).isEqualTo(NotificationService.DEFAULT_PAGE_SIZE);
        assertThat(NotificationService.clampSize(-5)).isEqualTo(NotificationService.DEFAULT_PAGE_SIZE);
        assertThat(NotificationService.clampSize(10)).isEqualTo(10);
        assertThat(NotificationService.clampSize(999)).isEqualTo(NotificationService.MAX_PAGE_SIZE);
    }

    @Test
    void listComputesPaginationMetadata() {
        Notification item = Notification.create(
                RECIPIENT, "TYPE", "CATEGORY", "Title", "Message", null, null, null, null);
        when(repository.findByRecipientUserId(RECIPIENT, 1, 2))
                .thenReturn(new NotificationPage(List.of(item), 3));

        PageResponse<NotificationDtos.NotificationResponse> page =
                service.getUserNotifications(RECIPIENT, 1, 2);

        assertThat(page.items()).hasSize(1);
        assertThat(page.page()).isEqualTo(1);
        assertThat(page.size()).isEqualTo(2);
        assertThat(page.totalElements()).isEqualTo(3);
        assertThat(page.totalPages()).isEqualTo(2);
        assertThat(page.hasNext()).isFalse();
        assertThat(page.hasPrevious()).isTrue();
    }

    @Test
    void markAsReadHidesAnotherUsersNotification() {
        when(repository.findByIdAndRecipientUserId(7L, RECIPIENT)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.markAsRead(7L, RECIPIENT))
                .isInstanceOf(ResourceNotFoundException.class);
        verify(repository, never()).save(any());
    }

    @Test
    void markAsReadIsIdempotent() {
        Notification read = Notification.create(
                RECIPIENT, "TYPE", "CATEGORY", "Title", "Message", null, null, null, null);
        read.markAsRead(Instant.parse("2026-01-01T00:00:00Z"));
        when(repository.findByIdAndRecipientUserId(7L, RECIPIENT)).thenReturn(Optional.of(read));

        service.markAsRead(7L, RECIPIENT);

        verify(repository, never()).save(any());
    }

    @Test
    void markAsReadPersistsFirstReadTimestamp() {
        Notification unread = Notification.create(
                RECIPIENT, "TYPE", "CATEGORY", "Title", "Message", null, null, null, null);
        when(repository.findByIdAndRecipientUserId(7L, RECIPIENT)).thenReturn(Optional.of(unread));
        when(repository.save(unread)).thenReturn(unread);

        service.markAsRead(7L, RECIPIENT);

        assertThat(unread.isRead()).isTrue();
        assertThat(unread.getReadAt()).isNotNull();
        verify(repository).save(unread);
    }

    @Test
    void markAllAsReadIsScopedToRecipient() {
        Instant now = Instant.now();
        when(repository.markAllAsRead(eq(RECIPIENT), any(Instant.class))).thenReturn(4);

        assertThat(service.markAllAsRead(RECIPIENT)).isEqualTo(4);
        verify(repository).markAllAsRead(eq(RECIPIENT), any(Instant.class));
    }

    @Test
    void createNotificationSkipsDuplicateDedupeKey() {
        when(repository.existsByRecipientUserIdAndDedupeKey(RECIPIENT, "key")).thenReturn(true);

        service.createNotification(new NotificationEvent(
                RECIPIENT, "TYPE", "CATEGORY", "Title", "Message", null, null, null, "key"));

        verify(repository, never()).save(any());
    }

    @Test
    void createNotificationIsIdempotentOnConcurrentDuplicate() {
        when(repository.existsByRecipientUserIdAndDedupeKey(RECIPIENT, "key")).thenReturn(false);
        when(repository.save(any())).thenThrow(new DataIntegrityViolationException("duplicate"));

        service.createNotification(new NotificationEvent(
                RECIPIENT, "TYPE", "CATEGORY", "Title", "Message", null, null, null, "key"));
    }

    @Test
    void unreadCountIsScopedToRecipient() {
        when(repository.countByRecipientUserIdAndIsReadFalse(RECIPIENT)).thenReturn(5L);

        assertThat(service.getUnreadCount(RECIPIENT)).isEqualTo(5);
        verify(repository).countByRecipientUserIdAndIsReadFalse(RECIPIENT);
    }
}
