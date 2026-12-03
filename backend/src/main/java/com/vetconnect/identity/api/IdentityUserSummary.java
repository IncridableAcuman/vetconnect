package com.vetconnect.identity.api;

import java.util.List;
import java.util.UUID;

/**
 * Immutable Identity user summary for other modules. Uses primitive values only so
 * consumers never import Identity domain or infrastructure packages.
 */
public record IdentityUserSummary(
        UUID id,
        String phoneNumber,
        String email,
        String firstName,
        String lastName,
        String status,
        List<String> roles
) {

    public IdentityUserSummary {
        roles = roles == null ? List.of() : List.copyOf(roles);
    }

    public boolean isActive() {
        return "ACTIVE".equals(status);
    }

    public boolean hasRole(String role) {
        return roles.contains(role);
    }
}
