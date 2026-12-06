package com.vetconnect.moderation.domain;

import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditEvent;
import com.vetconnect.shared.audit.AdminAuditTargetType;

import java.time.Instant;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;


public record ModerationAction(
        UUID id,
        UUID moderatorId,
        AdminAuditTargetType targetType,
        UUID targetId,
        AdminAuditAction actionType,
        String reason,
        Map<String, String> metadata,
        Instant createdAt
) {
    public ModerationAction {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(moderatorId, "moderatorId");
        Objects.requireNonNull(targetType, "targetType");
        Objects.requireNonNull(targetId, "targetId");
        Objects.requireNonNull(actionType, "actionType");
        Objects.requireNonNull(createdAt, "createdAt");
        metadata = metadata == null ? Map.of() : Map.copyOf(metadata);
        if (reason != null) reason = reason.trim();
        if (reason != null && reason.isEmpty()) reason = null;
        boolean reasonRequired = actionType == AdminAuditAction.REJECT
                || actionType == AdminAuditAction.BLOCK_USER;
        if (reasonRequired && (reason == null || reason.length() < 3)) {
            throw new IllegalArgumentException(
                    "A reason of at least 3 characters is required for " + actionType);
        }
        if (reason != null && reason.length() > 2000) {
            throw new IllegalArgumentException("Reason must be at most 2000 characters");
        }
    }

    public static ModerationAction record(UUID actorId, AdminAuditTargetType targetType, UUID targetId,
                                          AdminAuditAction actionType, String reason,
                                          Map<String, String> metadata, Instant createdAt) {
        Map<String, String> validatedMetadata = AuditMetadata.validate(metadata);
        return new ModerationAction(UUID.randomUUID(), actorId, targetType, targetId, actionType, reason, validatedMetadata, createdAt);
    }

    public UUID getId() { return id; }
    public UUID getModeratorId() { return moderatorId; }
    public AdminAuditTargetType getTargetType() { return targetType; }
    public UUID getTargetId() { return targetId; }
    public AdminAuditAction getAction() { return actionType; }
    public AdminAuditAction getActionType() { return actionType; }
    public String getReason() { return reason; }
    public Map<String, String> getMetadata() { return metadata; }
    public Instant getCreatedAt() { return createdAt; }

    public static ModerationAction rehydrate(UUID id, UUID moderatorId, AdminAuditTargetType targetType, UUID targetId,
                                            AdminAuditAction actionType, String reason, Map<String, String> metadata, Instant createdAt) {
        return new ModerationAction(id, moderatorId, targetType, targetId, actionType, reason, metadata, createdAt);
    }

    public static ModerationAction from(AdminAuditEvent event) {
        return record(event.actorId(), event.targetType(), event.targetId(), event.action(), event.reason(), event.metadata(), Instant.now());
    }
}
