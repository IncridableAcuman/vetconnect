package com.vetconnect.veterinary.domain;

import java.util.Optional;
import java.util.UUID;

/**
 * Persistence port for the VeterinaryProfile aggregate. Only this module's
 * infrastructure implements it; other modules must use {@code veterinary.api}.
 */
public interface VeterinaryProfileRepository {

    VeterinaryProfile save(VeterinaryProfile profile);

    Optional<VeterinaryProfile> findById(UUID id);

    Optional<VeterinaryProfile> findActiveById(UUID id);

    Optional<VeterinaryProfile> findActiveByProviderUserId(UUID providerUserId);

    boolean existsActiveByProviderUserId(UUID providerUserId);

    /**
     * Public directory query: only APPROVED, unblocked, non-deleted profiles match.
     */
    VeterinaryProfilePage findPublic(
            VeterinaryProfileFilter filter,
            int page,
            int size,
            VeterinarySort sort
    );

    /**
     * Admin moderation queue: non-deleted profiles, optionally filtered by status,
     * FIFO ordering (oldest first). When status is null all statuses are returned.
     */
    VeterinaryProfilePage findForModeration(ApprovalStatus status, int page, int size);

    /**
     * Admin lifecycle queue with optional active and deleted filters.
     */
    VeterinaryProfilePage findForModeration(
            ApprovalStatus status,
            Boolean active,
            Boolean deleted,
            int page,
            int size
    );

    /**
     * Dashboard statistics.
     */
    long countTotal();

    long countByApprovalStatus(ApprovalStatus status);
}
