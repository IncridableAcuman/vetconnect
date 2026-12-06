package com.vetconnect.shared.audit;

/**
 * Cross-cutting audit contract. Business modules emit {@link AdminAuditEvent}s
 * through this port; the Moderation module provides the append-only
 * implementation. This keeps the target modules independent of Moderation while
 * guaranteeing that every admin mutation is audited exactly once.
 */
public interface AdminAuditPort {

    /**
     * Records the event in the caller's transaction. Implementations must join the
     * caller's transaction so that the audit row and the moderated operation commit
     * or roll back together.
     */
    void record(AdminAuditEvent event);
}
