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
     * Revokes every still-active token in the family, used when reuse is detected.
     */
    int revokeFamily(UUID familyId, Instant now);

    /**
     * Revokes every still-active token for a user, used when an account is blocked.
     */
    int revokeAllForUser(UUID userId, Instant now);
}
