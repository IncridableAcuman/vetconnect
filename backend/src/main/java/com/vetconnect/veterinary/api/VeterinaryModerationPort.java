package com.vetconnect.veterinary.api;

import java.util.UUID;

/**
 * Cross-module contract exposed by the Veterinary module. Moderation orchestration
 * (M05) and Identity blocking call this port; no other module may touch Veterinary
 * persistence. Every review action records reviewer + timestamp transactionally.
 */
public interface VeterinaryModerationPort {

    /**
     * Approve a PENDING profile. Reviewer must not be the profile owner.
     */
    void approveProfile(UUID profileId, UUID reviewerId);

    /**
     * Reject a PENDING or APPROVED profile with a meaningful reason. Reviewer must
     * not be the profile owner.
     */
    void rejectProfile(UUID profileId, UUID reviewerId, String reason);

    /**
     * Hide all content owned by a blocked user without deleting it.
     */
    void suspendByOwner(UUID userId);

    /**
     * Restore visibility of content owned by an unblocked user.
     */
    void restoreByOwner(UUID userId);

    /**
     * Number of profiles awaiting review (for dashboards / moderation queues).
     */
    long countPendingReview();

    /**
     * Aggregate moderation counts for the admin dashboard. Kept in the api
     * contract so cross-module callers never depend on this module's domain
     * enums or repositories.
     */
    record ModerationStats(long total, long pending, long approved, long rejected) {
    }

    /** Aggregate profile counts by approval status. */
    ModerationStats moderationStats();
}
