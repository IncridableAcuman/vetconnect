package com.vetconnect.identity.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Persistence port for provider applications owned by Identity.
 */
public interface ProviderApplicationRepository {

    ProviderApplication save(ProviderApplication application);

    Optional<ProviderApplication> findById(UUID id);

    boolean existsByUserIdAndStatus(UUID userId, ProviderApplicationStatus status);

    List<ProviderApplication> findByUserIdOrderByCreatedAtDesc(UUID userId);

    List<ProviderApplication> findPageByStatus(
            ProviderApplicationStatus status,
            int page,
            int size
    );

    long countByStatus(ProviderApplicationStatus status);

    long countAll();
}
