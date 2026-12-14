package com.vetconnect.livestock.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Persistence port for the LivestockListing aggregate. Only this module's
 * infrastructure implements it; other modules must use {@code livestock.api}.
 */
public interface LivestockListingRepository {

    LivestockListing save(LivestockListing listing);

    Optional<LivestockListing> findById(UUID id);

    Optional<LivestockListing> findActiveById(UUID id);

    /** All active (non-deleted) listings owned by an owner, newest first. */
    LivestockListingPage findActiveByOwner(UUID ownerUserId, int page, int size);

    List<LivestockListing> findAllActiveByOwner(UUID ownerUserId);

    long countActiveByOwner(UUID ownerUserId);

    /** Aggregated counts for the owner dashboard: total, active, pending, sold, rejected. */
    LivestockOwnerStats countOwnerStats(UUID ownerUserId);

    /** Public by id: only APPROVED + ACTIVE + unblocked + non-deleted match. */
    Optional<LivestockListing> findPublicById(UUID id);

    /** Public: only APPROVED + ACTIVE + unblocked + non-deleted match. */
    LivestockListingPage findPublic(
            LivestockListingFilter filter,
            int page,
            int size,
            LivestockSort sort
    );

    /** Admin moderation queue: non-deleted, optional status, FIFO. status null = all. */
    LivestockListingPage findForModeration(ApprovalStatus status, int page, int size);

    long countPendingReview();

    /**
     * Dashboard statistics.
     */
    long countTotal();

    long countByModerationStatus(ApprovalStatus status);

    long countByListingStatus(LivestockListingStatus status);

    /** Non-deleted listings created grouped by UTC day within {@code [from, to)}. */
    java.util.List<DailyCount> countCreationsByDay(
            java.time.Instant from, java.time.Instant to);
}
