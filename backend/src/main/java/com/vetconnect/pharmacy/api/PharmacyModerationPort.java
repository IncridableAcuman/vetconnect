package com.vetconnect.pharmacy.api;

import java.util.UUID;

/**
 * Cross-module contract exposed by the Pharmacy module. Moderation orchestration
 * (M05) and Identity blocking call this port; no other module may touch Pharmacy
 * persistence. Every review action records reviewer + timestamp transactionally.
 *
 * <p>A provider may own multiple branches, so owner-scoped operations affect every
 * active branch owned by the user.</p>
 */
public interface PharmacyModerationPort {

    /**
     * Approve a PENDING branch. Reviewer must not be the branch owner.
     */
    void approveBranch(UUID branchId, UUID reviewerId);

    /**
     * Reject a PENDING or APPROVED branch with a meaningful reason. Reviewer must
     * not be the branch owner.
     */
    void rejectBranch(UUID branchId, UUID reviewerId, String reason);

    /**
     * Hide all pharmacy branches owned by a blocked user without deleting them.
     */
    void suspendByOwner(UUID userId);

    /**
     * Restore visibility of pharmacy branches owned by an unblocked user.
     */
    void restoreByOwner(UUID userId);

    /**
     * Number of branches awaiting review (for dashboards / moderation queues).
     */
    long countPendingReview();

    /**
     * Aggregate moderation counts for the admin dashboard. Kept in the api
     * contract so cross-module callers never depend on this module's domain
     * enums or repositories.
     */
    record ModerationStats(long total, long pending, long approved, long rejected) {
    }

    /** Aggregate branch counts by approval status. */
    ModerationStats moderationStats();
}
