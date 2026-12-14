package com.vetconnect.identity.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Persistence port for provider applications owned by Identity.
 */
public interface ProviderApplicationRepository {

    ProviderApplication save(ProviderApplication application);

    Optional<ProviderApplication> findById(UUID id);

    boolean existsByUserIdAndStatus(UUID userId, ProviderApplicationStatus status);

    List<ProviderApplication> findByUserIdOrderByCreatedAtDesc(UUID userId);

    List<ProviderApplication> findPageByStatus(
            ProviderApplicationStatus status,
            int page,
            int size
    );

    long countByStatus(ProviderApplicationStatus status);

    long countAll();

    /**
     * One page of applications matching the optional filters, ordered by the
     * whitelisted sort field with the id as a deterministic tiebreaker.
     */
    List<ProviderApplication> search(
            ProviderApplicationSearchCriteria criteria,
            ProviderApplicationSortField sortField,
            boolean ascending,
            int offset,
            int limit);

    /** Total applications matching the optional filters. */
    long countSearch(ProviderApplicationSearchCriteria criteria);

    /** Applications created grouped by UTC day within {@code [from, to)}. */
    List<DailyCount> countCreationsByDay(java.time.Instant from, java.time.Instant to);
}
