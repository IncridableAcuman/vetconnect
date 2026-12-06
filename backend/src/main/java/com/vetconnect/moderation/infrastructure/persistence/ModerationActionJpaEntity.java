package com.vetconnect.moderation.infrastructure.persistence;

import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * JPA mapping of the append-only audit table. Kept in infrastructure so the
 * domain model stays framework-free. {@link Immutable} makes Hibernate ignore
 * updates; the repository adapter only ever persists new rows.
 */
@Entity
@Table(name = "moderation_actions")
@Immutable
class ModerationActionJpaEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "moderator_id", nullable = false, updatable = false)
    private UUID moderatorId;

    @Enumerated(EnumType.STRING)
    @Column(name = "target_type", nullable = false, updatable = false, length = 32)
    private AdminAuditTargetType targetType;

    @Column(name = "target_id", nullable = false, updatable = false)
    private UUID targetId;

    @Enumerated(EnumType.STRING)
    @Column(name = "action_type", nullable = false, updatable = false, length = 32)
    private AdminAuditAction action;

    @Column(name = "reason")
    private String reason;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "metadata", columnDefinition = "jsonb")
    private Map<String, String> metadata;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected ModerationActionJpaEntity() {
    }

    ModerationActionJpaEntity(
            UUID id,
            UUID moderatorId,
            AdminAuditTargetType targetType,
            UUID targetId,
            AdminAuditAction action,
            String reason,
            Map<String, String> metadata,
            Instant createdAt
    ) {
        this.id = id;
        this.moderatorId = moderatorId;
        this.targetType = targetType;
        this.targetId = targetId;
        this.action = action;
        this.reason = reason;
        this.metadata = metadata;
        this.createdAt = createdAt;
    }

    UUID getId() {
        return id;
    }

    UUID getModeratorId() {
        return moderatorId;
    }

    AdminAuditTargetType getTargetType() {
        return targetType;
    }

    UUID getTargetId() {
        return targetId;
    }

    AdminAuditAction getAction() {
        return action;
    }

    String getReason() {
        return reason;
    }

    Map<String, String> getMetadata() {
        return metadata;
    }

    Instant getCreatedAt() {
        return createdAt;
    }
}
