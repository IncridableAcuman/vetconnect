package com.vetconnect.veterinary.infrastructure.persistence;

import com.vetconnect.veterinary.domain.VeterinaryProfile;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface SpringDataVeterinaryProfileRepository
        extends JpaRepository<VeterinaryProfile, UUID>, JpaSpecificationExecutor<VeterinaryProfile> {

    Optional<VeterinaryProfile> findByIdAndDeletedAtIsNull(UUID id);

    Optional<VeterinaryProfile> findByProviderUserIdAndDeletedAtIsNull(UUID providerUserId);

    boolean existsByProviderUserIdAndDeletedAtIsNull(UUID providerUserId);
}
