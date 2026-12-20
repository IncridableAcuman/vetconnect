package com.vetconnect.shared.notification;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SpringDataNotificationRepository extends JpaRepository<Notification, Long> {

    Optional<Notification> findByIdAndRecipientUserId(Long id, UUID recipientUserId);

    Page<Notification> findByRecipientUserId(UUID recipientUserId, Pageable pageable);

    long countByRecipientUserIdAndIsReadFalse(UUID recipientUserId);

    @Modifying
    @Query("""
            UPDATE Notification n
               SET n.isRead = true, n.readAt = :now, n.updatedAt = :now
             WHERE n.recipientUserId = :recipientUserId
               AND n.isRead = false
            """)
    int markAllAsRead(
            @Param("recipientUserId") UUID recipientUserId,
            @Param("now") Instant now);

    boolean existsByRecipientUserIdAndDedupeKey(UUID recipientUserId, String dedupeKey);
}
