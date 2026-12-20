package com.vetconnect.shared.notification;

import java.util.Objects;
import java.util.UUID;

/**
 * Immutable description of a business event that should produce one in-app
 * notification for one recipient.
 *
 * <p>Never place passwords, reset tokens, hashes or other secrets in the
 * title, message or action URL. Callers should emit only events that are
 * actually part of their business flow.</p>
 *
 * @param dedupeKey optional idempotency key. When present, at most one
 *                  notification per recipient is stored for the key.
 */
public record NotificationEvent(
        UUID recipientUserId,
        String type,
        String category,
        String title,
        String message,
        String relatedEntityType,
        String relatedEntityId,
        String actionUrl,
        String dedupeKey
) {

    public NotificationEvent {
        Objects.requireNonNull(recipientUserId, "recipientUserId");
        Objects.requireNonNull(type, "type");
        Objects.requireNonNull(category, "category");
        Objects.requireNonNull(title, "title");
        Objects.requireNonNull(message, "message");
    }

    public NotificationEvent(
            UUID recipientUserId,
            String type,
            String category,
            String title,
            String message,
            String relatedEntityType,
            String relatedEntityId,
            String actionUrl
    ) {
        this(recipientUserId, type, category, title, message,
                relatedEntityType, relatedEntityId, actionUrl, null);
    }
}
