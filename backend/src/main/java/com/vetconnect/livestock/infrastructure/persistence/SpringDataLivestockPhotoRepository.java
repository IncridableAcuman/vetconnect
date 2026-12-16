package com.vetconnect.livestock.infrastructure.persistence;

import com.vetconnect.livestock.domain.LivestockPhoto;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface SpringDataLivestockPhotoRepository extends JpaRepository<LivestockPhoto, UUID> {

    List<LivestockPhoto> findByListingIdOrderByDisplayOrderAscIdAsc(UUID listingId);

    List<LivestockPhoto> findByListingIdInOrderByListingIdAscDisplayOrderAscIdAsc(
            java.util.Collection<UUID> listingIds);

    long countByListingId(UUID listingId);

    void deleteByListingId(UUID listingId);

    @Query("select p.storageKey from LivestockPhoto p")
    List<String> findAllStorageKeysRaw();
}
