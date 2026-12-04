package com.vetconnect.livestock.infrastructure.persistence;

import com.vetconnect.livestock.domain.LivestockPhoto;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SpringDataLivestockPhotoRepository extends JpaRepository<LivestockPhoto, UUID> {

    List<LivestockPhoto> findByListingIdOrderByDisplayOrderAscIdAsc(UUID listingId);

    long countByListingId(UUID listingId);

    void deleteByListingId(UUID listingId);
}
