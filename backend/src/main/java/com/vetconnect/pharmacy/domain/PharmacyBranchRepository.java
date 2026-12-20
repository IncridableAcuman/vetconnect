package com.vetconnect.pharmacy.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Persistence port for the PharmacyBranch aggregate. Only this module's
 * infrastructure implements it; other modules must use {@code pharmacy.api}.
 *
 * <p>A provider may own multiple active branches, so provider lookups return
 * collections and there is no unique constraint on the owner.</p>
 */
public interface PharmacyBranchRepository {

    PharmacyBranch save(PharmacyBranch branch);

    Optional<PharmacyBranch> findById(UUID id);

    Optional<PharmacyBranch> findActiveById(UUID id);

    /**
     * All active (non-deleted) branches owned by a provider, newest first.
     */
    PharmacyBranchPage findActiveByProviderUserId(UUID providerUserId, int page, int size);

    /**
     * Every active branch owned by a provider, used for bulk owner block/restore.
     */
    List<PharmacyBranch> findAllActiveByProviderUserId(UUID providerUserId);

    long countActiveByProviderUserId(UUID providerUserId);

    /**
     * Public directory query: only APPROVED, unblocked, non-deleted branches match.
     */
    PharmacyBranchPage findPublic(
            PharmacyBranchFilter filter,
            int page,
            int size,
            PharmacySort sort
    );

    /**
     * Admin moderation queue: non-deleted branches, optionally filtered by status,
     * FIFO ordering (oldest first). When status is null all statuses are returned.
     */
    PharmacyBranchPage findForModeration(ApprovalStatus status, int page, int size);

    /**
     * Admin lifecycle queue with optional active and deleted filters.
     */
    PharmacyBranchPage findForModeration(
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
