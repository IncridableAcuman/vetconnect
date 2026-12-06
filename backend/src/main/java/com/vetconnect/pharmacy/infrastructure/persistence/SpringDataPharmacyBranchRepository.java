package com.vetconnect.pharmacy.infrastructure.persistence;

import com.vetconnect.pharmacy.domain.ApprovalStatus;
import com.vetconnect.pharmacy.domain.PharmacyBranch;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

public interface SpringDataPharmacyBranchRepository
        extends JpaRepository<PharmacyBranch, UUID>, JpaSpecificationExecutor<PharmacyBranch> {

    Optional<PharmacyBranch> findByIdAndDeletedAtIsNull(UUID id);

    List<PharmacyBranch> findByProviderUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID providerUserId);

    long countByProviderUserIdAndDeletedAtIsNull(UUID providerUserId);

    @Query("SELECT count(b) FROM PharmacyBranch b WHERE b.deletedAt IS NULL")
    long countTotal();

    @Query("SELECT count(b) FROM PharmacyBranch b WHERE b.deletedAt IS NULL AND b.approvalStatus = :status")
    long countByApprovalStatus(ApprovalStatus status);
}
