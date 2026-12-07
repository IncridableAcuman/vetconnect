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
     * Number of active platform users (M06.1 dashboard definition): distinct
     * users whose account status is ACTIVE and who hold at least one of the
     * USER or PROVIDER roles. ADMIN-only users are not counted; a user with
     * ADMIN+USER counts via USER. Blocked users never count. A USER+PROVIDER
     * user counts once.
     */
    long countActiveUsers();

    /**
     * Total provider applications.
     */
    long countTotalProviderApplications();

    /**
     * Provider applications by status.
     */
    long countProviderApplicationsByStatus(ProviderApplicationStatus status);

    /**
     * Aggregate provider-application counts for the admin dashboard. Kept in
     * the api contract so cross-module callers do not need the Identity domain
     * status enum.
     */
    record ProviderApplicationStats(long total, long pending, long approved, long rejected) {
    }

    /** Aggregate provider-application counts by status. */
    ProviderApplicationStats providerApplicationStats();

    /**
     * Enum for role names to avoid cross-module dependency on Identity domain.
     */
    enum RoleName {
        USER,
        PROVIDER,
        ADMIN
    }
}
