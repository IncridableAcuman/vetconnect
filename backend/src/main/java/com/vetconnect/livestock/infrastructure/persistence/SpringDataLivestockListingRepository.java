package com.vetconnect.livestock.infrastructure.persistence;

import com.vetconnect.livestock.domain.ApprovalStatus;
import com.vetconnect.livestock.domain.LivestockListing;
import com.vetconnect.livestock.domain.LivestockListingStatus;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

public interface SpringDataLivestockListingRepository
        extends JpaRepository<LivestockListing, UUID>, JpaSpecificationExecutor<LivestockListing> {

    Optional<LivestockListing> findByIdAndDeletedAtIsNull(UUID id);

    List<LivestockListing> findByOwnerUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID ownerUserId);

    long countByOwnerUserIdAndDeletedAtIsNull(UUID ownerUserId);

    @Query("""
        SELECT count(l) FROM LivestockListing l
        WHERE l.ownerUserId = :ownerUserId
          AND l.deletedAt IS NULL
          AND l.listingStatus = :status
        """)
    long countByOwnerAndListingStatus(
            UUID ownerUserId,
            LivestockListingStatus status);

    @Query("""
        SELECT count(l) FROM LivestockListing l
        WHERE l.ownerUserId = :ownerUserId
          AND l.deletedAt IS NULL
          AND l.moderationStatus = :status
        """)
    long countByOwnerAndModerationStatus(
            UUID ownerUserId,
            com.vetconnect.livestock.domain.ApprovalStatus status);

    @Query("SELECT count(l) FROM LivestockListing l WHERE l.deletedAt IS NULL")
    long countTotal();

    @Query("SELECT count(l) FROM LivestockListing l WHERE l.deletedAt IS NULL AND l.moderationStatus = :status")
    long countByModerationStatus(ApprovalStatus status);

    @Query("SELECT count(l) FROM LivestockListing l WHERE l.deletedAt IS NULL AND l.listingStatus = :status")
    long countByListingStatus(LivestockListingStatus status);
}
