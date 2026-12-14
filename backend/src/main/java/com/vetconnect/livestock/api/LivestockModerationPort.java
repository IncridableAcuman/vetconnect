package com.vetconnect.livestock.api;

import java.util.UUID;

/**
 * Cross-module contract exposed by the Livestock module for a future Moderation
 * module (M06). **Not** a dependency on Moderation; Livestock does not import
 * {@code com.vetconnect.moderation}. Every operation is transactional. Owner
 * identity comes from a verified id; reviewer cannot be the listing owner.
 */
public interface LivestockModerationPort {

    /** Approve a PENDING listing. Reviewer must not be the owner. */
    void approveListing(UUID listingId, UUID reviewerId);

    /** Reject a PENDING or APPROVED listing with a meaningful reason. Reviewer must not be the owner. */
    void rejectListing(UUID listingId, UUID reviewerId, String reason);

    /** Hide all listings owned by a blocked user without deleting them. */
    void suspendByOwner(UUID ownerUserId);

    /** Restore visibility of listings owned by an unblocked user. */
    void restoreByOwner(UUID ownerUserId);

    /** Number of listings awaiting review (for dashboards / moderation queues). */
    long countPendingReview();

    /**
     * Aggregate moderation counts for the admin dashboard. Kept in the api
     * contract so cross-module callers never depend on this module's domain
     * types or repositories.
     *
     * @param total listings in the moderation scope
     * @param pendingReview listings awaiting review
     * @param approved listings with APPROVED moderation status (independent
     *                of listing status)
     * @param sold listings with SOLD listing status
     * @param active listings with ACTIVE listing status (kept for backward
     *                compatibility; overlaps the moderation groups)
     * @param rejected listings rejected in moderation
     */
    record ModerationStats(
            long total, long pendingReview, long approved, long sold, long active, long rejected) {
    }

    /** Aggregate listing counts for dashboards. */
    ModerationStats moderationStats();

    /** One UTC calendar day and the number of listings created on it. */
    record DailyCount(java.time.LocalDate date, long count) {
    }

    /** Non-deleted listings created per UTC day within {@code [from, to)}. */
    java.util.List<DailyCount> listingCreations(
            java.time.Instant from, java.time.Instant to);
}
