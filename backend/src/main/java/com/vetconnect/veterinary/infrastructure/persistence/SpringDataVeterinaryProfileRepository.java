package com.vetconnect.veterinary.infrastructure.persistence;

import com.vetconnect.veterinary.domain.ApprovalStatus;
import com.vetconnect.veterinary.domain.VeterinaryProfile;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

public interface SpringDataVeterinaryProfileRepository
        extends JpaRepository<VeterinaryProfile, UUID>, JpaSpecificationExecutor<VeterinaryProfile> {

    Optional<VeterinaryProfile> findByIdAndDeletedAtIsNull(UUID id);

    Optional<VeterinaryProfile> findByProviderUserIdAndDeletedAtIsNull(UUID providerUserId);

    boolean existsByProviderUserIdAndDeletedAtIsNull(UUID providerUserId);

    @Query("SELECT count(v) FROM VeterinaryProfile v WHERE v.deletedAt IS NULL")
    long countTotal();

    @Query("SELECT count(v) FROM VeterinaryProfile v WHERE v.deletedAt IS NULL AND v.approvalStatus = :status")
    long countByApprovalStatus(ApprovalStatus status);
}
