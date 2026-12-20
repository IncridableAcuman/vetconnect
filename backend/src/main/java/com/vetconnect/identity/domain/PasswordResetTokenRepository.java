package com.vetconnect.identity.domain;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * Persistence port for hashed single-use password reset tokens.
 */
public interface PasswordResetTokenRepository {

    PasswordResetToken save(PasswordResetToken token);

    /**
     * Scalar projection used to learn the token owner before taking the per-user
     * advisory lock, mirroring the refresh-token lock ordering.
     */
    Optional<UUID> findUserIdByTokenHash(String tokenHash);

    /**
     * Locks the token row ({@code SELECT ... FOR UPDATE}) so concurrent resets of
     * the same token serialize: the loser observes the committed consumption and
     * is rejected instead of resetting the password twice.
     */
    Optional<PasswordResetToken> findByTokenHashForUpdate(String tokenHash);

    /**
     * Marks every still-unconsumed token of the user as consumed, invalidating
     * older reset links when a new one is issued or a password is changed.
     */
    int invalidateOutstandingForUser(UUID userId, Instant now);
}
