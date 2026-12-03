package com.vetconnect.identity.api;

import java.util.Optional;
import java.util.UUID;

/**
 * Read-only Identity contract used by authentication and other business modules.
 */
public interface IdentityQueryPort {

    Optional<IdentityUserSummary> findUserSummary(UUID userId);

    boolean isUserActive(UUID userId);
}
