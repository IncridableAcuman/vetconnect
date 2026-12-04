package com.vetconnect.pharmacy.infrastructure.persistence;

import com.vetconnect.pharmacy.domain.PharmacyBranch;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface SpringDataPharmacyBranchRepository
        extends JpaRepository<PharmacyBranch, UUID>, JpaSpecificationExecutor<PharmacyBranch> {

    Optional<PharmacyBranch> findByIdAndDeletedAtIsNull(UUID id);

    List<PharmacyBranch> findByProviderUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID providerUserId);

    long countByProviderUserIdAndDeletedAtIsNull(UUID providerUserId);
}
