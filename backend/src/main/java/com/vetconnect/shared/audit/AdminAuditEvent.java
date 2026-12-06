package com.vetconnect.shared.audit;

import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/**
 * Immutable description of one administrative action. Emitted by the module that
 * performs the action and recorded by the Moderation module.
 *
 * <p>The actor id must come from the authenticated principal. Metadata is an
 * optional, flat, non-sensitive context map (see the moderation metadata
 * allowlist); it must never contain credentials, tokens, secrets or unnecessary
 * personal data.</p>
 */
public record AdminAuditEvent(
        UUID actorId,
        AdminAuditTargetType targetType,
        UUID targetId,
        AdminAuditAction action,
        String reason,
        Map<String, String> metadata
) {

    public AdminAuditEvent {
        Objects.requireNonNull(actorId, "actorId");
        Objects.requireNonNull(targetType, "targetType");
        Objects.requireNonNull(targetId, "targetId");
        Objects.requireNonNull(action, "action");
        metadata = metadata == null ? Map.of() : Map.copyOf(metadata);
    }
}
