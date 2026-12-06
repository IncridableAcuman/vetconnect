package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.ProviderApplication;
import com.vetconnect.identity.domain.ProviderApplicationStatus;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SpringDataProviderApplicationRepository
        extends JpaRepository<ProviderApplication, UUID> {

    boolean existsByUserIdAndStatus(UUID userId, ProviderApplicationStatus status);

    List<ProviderApplication> findByUserIdOrderByCreatedAtDesc(UUID userId);

    Page<ProviderApplication> findByStatus(
            ProviderApplicationStatus status,
            Pageable pageable
    );

    long countByStatus(ProviderApplicationStatus status);

    long count();
}
