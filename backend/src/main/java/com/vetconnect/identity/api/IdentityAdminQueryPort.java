package com.vetconnect.identity.api;

import com.vetconnect.identity.domain.ProviderApplicationStatus;
import java.util.List;
import java.util.UUID;

/**
 * Read-only administrative Identity queries for the dashboard.
 * Exposed to Moderation module; Identity does not depend on Moderation.
 */
public interface IdentityAdminQueryPort {

    /**
     * Total number of users.
     */
    long countTotalUsers();

    /**
     * Number of users with USER role.
     */
    long countUsersWithRole(RoleName role);

    /**
     * Number of blocked users.
     */
    long countBlockedUsers();

    /**
     * Total provider applications.
     */
    long countTotalProviderApplications();

    /**
     * Provider applications by status.
     */
    long countProviderApplicationsByStatus(ProviderApplicationStatus status);

    /**
     * Enum for role names to avoid cross-module dependency on Identity domain.
     */
    enum RoleName {
        USER,
        PROVIDER,
        ADMIN
    }
}
