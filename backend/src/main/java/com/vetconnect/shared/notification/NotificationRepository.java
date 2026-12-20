package com.vetconnect.shared.notification;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * Persistence port for {@link Notification}. Every read and write is scoped by
 * the recipient user id, so ownership is enforced in the query itself.
 */
public interface NotificationRepository {

    Notification save(Notification notification);

    /** Loads one notification only when it belongs to the given recipient. */
    Optional<Notification> findByIdAndRecipientUserId(Long id, UUID recipientUserId);

    /** Newest-first page of one recipient's notifications. */
    NotificationPage findByRecipientUserId(UUID recipientUserId, int page, int size);

    long countByRecipientUserIdAndIsReadFalse(UUID recipientUserId);

    /** Marks every unread notification of the recipient as read; returns rows updated. */
    int markAllAsRead(UUID recipientUserId, Instant now);

    boolean existsByRecipientUserIdAndDedupeKey(UUID recipientUserId, String dedupeKey);
}
