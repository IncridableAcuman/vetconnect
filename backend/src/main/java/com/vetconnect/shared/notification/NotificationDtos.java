package com.vetconnect.shared.notification;

import java.time.Instant;

/**
 * REST payloads for the notification endpoints.
 */
public final class NotificationDtos {

    private NotificationDtos() {
    }

    public record NotificationResponse(
            Long id,
            String type,
            String category,
            String title,
            String message,
            String relatedEntityType,
            String relatedEntityId,
            String actionUrl,
            boolean isRead,
            Instant readAt,
            Instant createdAt
    ) {
    }

    public record UnreadCountResponse(long unreadCount) {
    }

    public record MarkAllReadResponse(int updated) {
    }
}
