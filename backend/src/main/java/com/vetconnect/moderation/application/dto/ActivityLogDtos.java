package com.vetconnect.moderation.application.dto;

import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/**
 * Read-only admin activity-log contracts. They expose only what the audit schema
 * stores safely: no credentials, tokens, cookies or persistence internals.
 */
public final class ActivityLogDtos {

    private ActivityLogDtos() {
    }

    /** Minimal actor label resolved through Identity; never contact details. */
    public record ActorView(UUID id, String firstName, String lastName) {
    }

    public record ActivityLogEntryResponse(
            UUID id,
            UUID actorId,
            ActorView actor,
            AdminAuditAction action,
            AdminAuditTargetType targetType,
            UUID targetId,
            Map<String, String> metadata,
            Instant occurredAt
    ) {
    }
}
