package com.vetconnect.shared.notification;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;

@Component
class NotificationRepositoryAdapter implements NotificationRepository {

    private final SpringDataNotificationRepository repository;

    NotificationRepositoryAdapter(SpringDataNotificationRepository repository) {
        this.repository = repository;
    }

    @Override
    public Notification save(Notification notification) {
        return repository.save(notification);
    }

    @Override
    public Optional<Notification> findByIdAndRecipientUserId(Long id, UUID recipientUserId) {
        if (id == null || recipientUserId == null) {
            return Optional.empty();
        }
        return repository.findByIdAndRecipientUserId(id, recipientUserId);
    }

    @Override
    public NotificationPage findByRecipientUserId(UUID recipientUserId, int page, int size) {
        Pageable pageable = PageRequest.of(page, size,
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id")));
        Page<Notification> result = repository.findByRecipientUserId(recipientUserId, pageable);
        return new NotificationPage(result.getContent(), result.getTotalElements());
    }

    @Override
    public long countByRecipientUserIdAndIsReadFalse(UUID recipientUserId) {
        return repository.countByRecipientUserIdAndIsReadFalse(recipientUserId);
    }

    @Override
    public int markAllAsRead(UUID recipientUserId, Instant now) {
        return repository.markAllAsRead(recipientUserId, now);
    }

    @Override
    public boolean existsByRecipientUserIdAndDedupeKey(UUID recipientUserId, String dedupeKey) {
        if (recipientUserId == null || dedupeKey == null) {
            return false;
        }
        return repository.existsByRecipientUserIdAndDedupeKey(recipientUserId, dedupeKey);
    }
}
