package com.vetconnect.shared.notification;

import com.vetconnect.shared.domain.BaseAuditableEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * In-app notification owned by exactly one recipient user.
 *
 * <p>The recipient is always a server-resolved user id; no client payload can
 * choose another recipient. New notifications are unread. Marking a
 * notification as read records {@code readAt} once and is idempotent: a
 * repeated mark keeps the original timestamp.</p>
 */
@Entity
@Table(name = "notifications")
public class Notification extends BaseAuditableEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "recipient_user_id", nullable = false, updatable = false)
    private UUID recipientUserId;

    @Column(name = "type", nullable = false, length = 50)
    private String type;

    @Column(name = "category", nullable = false, length = 50)
    private String category;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "message", nullable = false, columnDefinition = "text")
    private String message;

    @Column(name = "related_entity_type", length = 100)
    private String relatedEntityType;

    @Column(name = "related_entity_id", length = 100)
    private String relatedEntityId;

    @Column(name = "action_url", length = 512)
    private String actionUrl;

    @Column(name = "dedupe_key", length = 255, updatable = false)
    private String dedupeKey;

    @Column(name = "is_read", nullable = false)
    private boolean isRead = false;

    @Column(name = "read_at")
    private Instant readAt;

    protected Notification() {
    }

    private Notification(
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
        this.recipientUserId = Objects.requireNonNull(recipientUserId, "recipientUserId");
        this.type = requireText(type, "type", 50);
        this.category = requireText(category, "category", 50);
        this.title = requireText(title, "title", 255);
        this.message = Objects.requireNonNull(message, "message");
        if (message.isBlank()) {
            throw new IllegalArgumentException("message must not be blank");
        }
        this.relatedEntityType = optionalText(relatedEntityType, "relatedEntityType", 100);
        this.relatedEntityId = optionalText(relatedEntityId, "relatedEntityId", 100);
        this.actionUrl = safeActionUrl(actionUrl);
        this.dedupeKey = optionalText(dedupeKey, "dedupeKey", 255);
        this.isRead = false;
    }

    public static Notification create(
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
        return new Notification(
                recipientUserId,
                type,
                category,
                title,
                message,
                relatedEntityType,
                relatedEntityId,
                actionUrl,
                dedupeKey
        );
    }

    public static Notification create(
            UUID recipientUserId,
            String type,
            String category,
            String title,
            String message,
            String relatedEntityType,
            String relatedEntityId,
            String actionUrl
    ) {
        return create(recipientUserId, type, category, title, message,
                relatedEntityType, relatedEntityId, actionUrl, null);
    }

    /**
     * Marks the notification as read. The first call stores the timestamp; later
     * calls leave it unchanged.
     */
    public void markAsRead(Instant now) {
        if (this.isRead) {
            return;
        }
        this.isRead = true;
        this.readAt = Objects.requireNonNull(now, "now");
    }

    private static String requireText(String value, String field, int maxLength) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(field + " must not be blank");
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            throw new IllegalArgumentException(field + " exceeds " + maxLength + " characters");
        }
        return trimmed;
    }

    private static String optionalText(String value, String field, int maxLength) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            throw new IllegalArgumentException(field + " exceeds " + maxLength + " characters");
        }
        return trimmed;
    }

    /**
     * Action URLs are rendered by the client, so only same-origin absolute
     * paths are accepted. Schemes ({@code javascript:}), protocol-relative
     * URLs ({@code //host}) and backslash tricks are rejected at the domain
     * boundary as defence in depth.
     */
    private static String safeActionUrl(String value) {
        String url = optionalText(value, "actionUrl", 512);
        if (url == null) {
            return null;
        }
        if (!url.startsWith("/") || url.startsWith("//") || url.contains("\\")
                || url.chars().anyMatch(Character::isISOControl)) {
            throw new IllegalArgumentException("actionUrl must be a safe internal path");
        }
        return url;
    }

    public Long getId() {
        return id;
    }

    public UUID getRecipientUserId() {
        return recipientUserId;
    }

    public String getType() {
        return type;
    }

    public String getCategory() {
        return category;
    }

    public String getTitle() {
        return title;
    }

    public String getMessage() {
        return message;
    }

    public String getRelatedEntityType() {
        return relatedEntityType;
    }

    public String getRelatedEntityId() {
        return relatedEntityId;
    }

    public String getActionUrl() {
        return actionUrl;
    }

    public String getDedupeKey() {
        return dedupeKey;
    }

    public boolean isRead() {
        return isRead;
    }

    public Instant getReadAt() {
        return readAt;
    }

    @Override
    public String toString() {
        return "Notification{"
                + "id=" + id
                + ", recipientUserId=" + recipientUserId
                + ", type='" + escape(type) + '\''
                + ", category='" + escape(category) + '\''
                + ", title='" + escape(title) + '\''
                + ", isRead=" + isRead
                + ", readAt=" + readAt
                + ", createdAt=" + getCreatedAt()
                + '}';
    }

    private static String escape(String value) {
        if (value == null) {
            return "null";
        }
        return value.replace("\\", "\\\\")
                .replace("'", "\\'")
                .replace("\n", "\\n")
                .replace("\r", "\\r");
    }
}
