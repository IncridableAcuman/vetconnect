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
     * Scalar projection used only to learn a token's owner before taking the
     * per-user advisory lock. It deliberately does not load the entity into the
     * persistence context: a later {@code SELECT ... FOR UPDATE} must observe
     * the committed row state, not a stale first-level-cache copy.
     */
    Optional<UUID> findUserIdByTokenHash(String tokenHash);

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
     * Takes a transaction-scoped PostgreSQL advisory lock for one user. Every
     * operation that can revoke more than one token (refresh, reuse handling,
     * logout, blocked-account revocation) takes it before touching token rows,
     * so concurrent requests for the same user serialize in one consistent
     * order instead of deadlocking on row locks.
     */
    void lockUser(UUID userId);

    /**
     * Deletes up to {@code limit} tokens whose family absolute expiry is
     * before {@code familyExpiredBefore} (dead families only; active
     * families are never touched). Batched and idempotent: safe to re-run.
     *
     * @return number of rows deleted
     */
    int deleteExpiredFamilies(Instant familyExpiredBefore, int limit);
}
