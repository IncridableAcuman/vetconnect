package com.vetconnect.moderation.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ModerationActionRepository {
    ModerationAction save(ModerationAction action);
    Optional<ModerationAction> findById(UUID id);
    List<ModerationAction> findRecent(int limit);

    /**
     * Read-only filtered page ordered by the whitelisted sort field with the
     * id as a deterministic tiebreaker.
     */
    List<ModerationAction> search(
            ModerationActionSearchCriteria criteria,
            ModerationActionSortField sortField,
            boolean ascending,
            int offset,
            int limit);

    /** Total rows matching the filters. */
    long countSearch(ModerationActionSearchCriteria criteria);

    /**
     * Actions grouped by UTC day and action type inside {@code [from, to)}.
     * Aggregated in the database for the admin analytics dashboard.
     */
    List<ModerationActionDailyCount> countByDayAndAction(
            java.time.Instant from, java.time.Instant to);
}
