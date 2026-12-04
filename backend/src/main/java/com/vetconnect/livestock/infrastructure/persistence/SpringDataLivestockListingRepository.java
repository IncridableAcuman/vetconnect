package com.vetconnect.livestock.infrastructure.persistence;

import com.vetconnect.livestock.domain.LivestockListing;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface SpringDataLivestockListingRepository
        extends JpaRepository<LivestockListing, UUID>, JpaSpecificationExecutor<LivestockListing> {

    Optional<LivestockListing> findByIdAndDeletedAtIsNull(UUID id);

    List<LivestockListing> findByOwnerUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID ownerUserId);

    long countByOwnerUserIdAndDeletedAtIsNull(UUID ownerUserId);
}
