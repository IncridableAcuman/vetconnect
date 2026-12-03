package com.vetconnect.shared.security;

import java.util.Set;
import java.util.UUID;

/**
 * Server-resolved principal for an authenticated request. Roles come from the
 * database, never from client-supplied data or unverified token claims.
 */
public record AuthenticatedUser(UUID userId, Set<String> roles) {

    public AuthenticatedUser {
        roles = roles == null ? Set.of() : Set.copyOf(roles);
    }

    public boolean hasRole(String role) {
        return roles.contains(role);
    }
}
