package com.vetconnect.shared.notification;

import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Application service for in-app notifications.
 *
 * <p>Every user-facing operation takes the recipient id from the caller's
 * authenticated principal (resolved by the controller) and every repository
 * query is scoped by that recipient id. Creation is idempotent when an event
 * carries a dedupe key and runs in its own transaction so a storage failure can
 * never affect the originating business operation.</p>
 */
@Service
public class NotificationService {

    public static final int DEFAULT_PAGE_SIZE = 20;
    public static final int MAX_PAGE_SIZE = 50;

    private final NotificationRepository notificationRepository;

    public NotificationService(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    /**
     * Stores one notification for the event's recipient. Duplicate events with
     * the same dedupe key are ignored.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void createNotification(NotificationEvent event) {
        if (event == null) {
            return;
        }
        if (event.dedupeKey() != null
                && notificationRepository.existsByRecipientUserIdAndDedupeKey(
                        event.recipientUserId(), event.dedupeKey())) {
            return;
        }
        Notification notification = Notification.create(
                event.recipientUserId(),
                event.type(),
                event.category(),
                event.title(),
                event.message(),
                event.relatedEntityType(),
                event.relatedEntityId(),
                event.actionUrl(),
                event.dedupeKey()
        );
        try {
            notificationRepository.save(notification);
        } catch (DataIntegrityViolationException duplicate) {
            // A concurrent insert won the unique (recipient, dedupe_key) race.
            // The notification already exists, so the event is idempotent.
        }
    }

    @Transactional(readOnly = true)
    public PageResponse<NotificationDtos.NotificationResponse> getUserNotifications(
            UUID recipientUserId,
            int page,
            int size
    ) {
        int safePage = Math.max(page, 0);
        int safeSize = clampSize(size);
        NotificationPage result = notificationRepository.findByRecipientUserId(
                recipientUserId, safePage, safeSize);
        List<NotificationDtos.NotificationResponse> items = result.items().stream()
                .map(NotificationService::toResponse)
                .toList();
        int totalPages = (int) Math.ceil((double) result.totalElements() / safeSize);
        return new PageResponse<>(
                items,
                safePage,
                safeSize,
                result.totalElements(),
                totalPages,
                safePage + 1 < totalPages,
                safePage > 0
        );
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(UUID recipientUserId) {
        return notificationRepository.countByRecipientUserIdAndIsReadFalse(recipientUserId);
    }

    /**
     * Marks one owned notification as read. A notification owned by another
     * user is reported as not found, so its existence is not revealed.
     */
    @Transactional
    public void markAsRead(Long notificationId, UUID recipientUserId) {
        Notification notification = notificationRepository
                .findByIdAndRecipientUserId(notificationId, recipientUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));
        if (notification.isRead()) {
            return;
        }
        notification.markAsRead(Instant.now());
        notificationRepository.save(notification);
    }

    @Transactional
    public int markAllAsRead(UUID recipientUserId) {
        return notificationRepository.markAllAsRead(recipientUserId, Instant.now());
    }

    static int clampSize(int size) {
        if (size < 1) {
            return DEFAULT_PAGE_SIZE;
        }
        return Math.min(size, MAX_PAGE_SIZE);
    }

    private static NotificationDtos.NotificationResponse toResponse(Notification notification) {
        return new NotificationDtos.NotificationResponse(
                notification.getId(),
                notification.getType(),
                notification.getCategory(),
                notification.getTitle(),
                notification.getMessage(),
                notification.getRelatedEntityType(),
                notification.getRelatedEntityId(),
                notification.getActionUrl(),
                notification.isRead(),
                notification.getReadAt(),
                notification.getCreatedAt()
        );
    }
}
