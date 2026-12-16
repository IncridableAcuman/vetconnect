package com.vetconnect.livestock.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Persistence port for {@link LivestockPhoto} metadata. Binaries are handled by
 * {@code com.vetconnect.livestock.api.LivestockPhotoStoragePort}. Only this
 * module's infrastructure implements it.
 */
public interface LivestockPhotoRepository {

    LivestockPhoto save(LivestockPhoto photo);

    Optional<LivestockPhoto> findById(UUID id);

    /** Ordered photos for a listing (displayOrder asc, id tiebreaker). */
    List<LivestockPhoto> findByListingId(UUID listingId);

    /**
     * Ordered photos for several listings in one query, grouped by the caller.
     * Used by page mappings so a page of N listings does not issue N queries.
     */
    List<LivestockPhoto> findByListingIds(java.util.Collection<UUID> listingIds);

    long countByListingId(UUID listingId);

    void delete(LivestockPhoto photo);

    void deleteByListingId(UUID listingId);

    /**
     * All storage keys currently referenced by valid photo records. Required by
     * the orphan sweeper: an empty/missing implementation would make retention
     * unsafe, so it is deliberately not defaulted.
     */
    java.util.Set<String> findAllStorageKeys();
}
