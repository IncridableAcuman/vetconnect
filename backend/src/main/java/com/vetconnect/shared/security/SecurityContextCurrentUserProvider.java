package com.vetconnect.shared.security;

import com.vetconnect.shared.exception.BusinessException;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/**
 * Reads the authenticated principal from the server-side security context.
 */
@Component
public class SecurityContextCurrentUserProvider implements CurrentUserProvider {

    @Override
    public UUID currentUserId() {
        return principal().userId();
    }

    @Override
    public Set<String> currentRoles() {
        return principal().roles();
    }

    @Override
    public boolean hasRole(String role) {
        return principal().hasRole(role);
    }

    private AuthenticatedUser principal() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null
                || !authentication.isAuthenticated()
                || !(authentication.getPrincipal() instanceof AuthenticatedUser user)) {
            throw new BusinessException(
                    "UNAUTHORIZED",
                    HttpStatus.UNAUTHORIZED,
                    "Authentication is required"
            );
        }
        return user;
    }
}
