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
}
