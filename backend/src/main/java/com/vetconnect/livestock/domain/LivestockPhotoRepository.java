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

    long countByListingId(UUID listingId);

    void delete(LivestockPhoto photo);

    void deleteByListingId(UUID listingId);

    /** All storage keys currently referenced by valid photo records. */
    default java.util.Set<String> findAllStorageKeys() {
        return java.util.Collections.emptySet();
    }
}
