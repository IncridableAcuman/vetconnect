package com.vetconnect.moderation.domain;

import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import java.time.Instant;
import java.util.UUID;

/**
 * Optional filters for the admin activity log. A {@code null} field means "not
 * filtered". The date range is inclusive on both ends.
 */
public record ModerationActionSearchCriteria(
        UUID actorId,
        AdminAuditAction action,
        AdminAuditTargetType targetType,
        UUID targetId,
        Instant from,
        Instant to
) {

    public static ModerationActionSearchCriteria empty() {
        return new ModerationActionSearchCriteria(null, null, null, null, null, null);
    }
}
