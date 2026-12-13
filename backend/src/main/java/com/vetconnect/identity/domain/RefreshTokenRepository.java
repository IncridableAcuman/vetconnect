package com.vetconnect.identity.domain;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * Persistence port for hashed {@link RefreshToken} records.
 */
public interface RefreshTokenRepository {

    RefreshToken save(RefreshToken refreshToken);

    Optional<RefreshToken> findByTokenHash(String tokenHash);

    /**
     * Locks the token row ({@code SELECT ... FOR UPDATE}) for the duration of the
     * caller's transaction. Rotation must use this variant so two concurrent
     * refreshes of the same token serialize and only one can succeed.
     */
    Optional<RefreshToken> findByTokenHashForUpdate(String tokenHash);

    /**
     * Revokes every still-active token in the family, used when reuse is detected.
     */
    int revokeFamily(UUID familyId, Instant now);

    /**
     * Revokes every still-active token for a user, used when an account is blocked.
     */
    int revokeAllForUser(UUID userId, Instant now);

    /**
     * Locks every row of a family in id order ({@code SELECT ... FOR UPDATE}).
     * Logout takes this after locking the presented token so concurrent
     * family-wide operations acquire row locks in a consistent order,
     * minimizing deadlock risk.
     */
    void lockFamilyRows(UUID familyId);

    /**
     * Deletes up to {@code limit} tokens whose family absolute expiry is
     * before {@code familyExpiredBefore} (dead families only; active
     * families are never touched). Batched and idempotent: safe to re-run.
     *
     * @return number of rows deleted
     */
    int deleteExpiredFamilies(Instant familyExpiredBefore, int limit);
}
