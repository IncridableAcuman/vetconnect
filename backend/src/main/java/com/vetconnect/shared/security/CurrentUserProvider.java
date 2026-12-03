package com.vetconnect.shared.security;

import java.util.Set;
import java.util.UUID;

/**
 * Access point for the verified authenticated user of the current request.
 */
public interface CurrentUserProvider {

    UUID currentUserId();

    Set<String> currentRoles();

    boolean hasRole(String role);
}
