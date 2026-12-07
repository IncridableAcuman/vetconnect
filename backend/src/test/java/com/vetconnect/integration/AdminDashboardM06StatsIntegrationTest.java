package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * M06.1 statistics semantics: {@code users.active}, {@code livestock.approved},
 * {@code livestock.sold}, soft-delete exclusion, PROVIDER authorization and
 * metadata-free recent activity.
 *
 * <p>Counts are asserted as deltas against SQL baselines using the exact
 * dashboard definitions, because the shared PostgreSQL container accumulates
 * rows from other integration suites. This file is independent from
 * {@code AdminDashboardIntegrationTest} (other session) and does not modify it.</p>
 */
class AdminDashboardM06StatsIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";
    private static final String DASHBOARD_PATH = "/api/v1/admin/dashboard";

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void activeUsersCountsDistinctUserProviderExcludesAdminOnlyAndBlocked() {
        String token = adminToken();
        long before = sqlCount("""
                SELECT count(distinct u.id) FROM users u
                JOIN user_roles ur ON ur.user_id = u.id
                JOIN roles r ON r.id = ur.role_id
                WHERE u.account_status = 'ACTIVE' AND r.name IN ('USER', 'PROVIDER')
                """);

        insertUser("ACTIVE", "USER");                    // +1
        insertUser("ACTIVE", "PROVIDER");                // +1 (provider-only)
        insertUser("ACTIVE", "USER", "PROVIDER");        // +1 distinct, not +2
        insertUser("ACTIVE", "ADMIN", "USER");           // +1 via USER role
        insertUser("ACTIVE", "ADMIN");                   // +0 admin-only excluded
        insertUser("ACTIVE");                            // +0 no roles at all (QA F3)
        insertUser("BLOCKED", "USER");                   // +0 blocked excluded
        insertUser("BLOCKED", "USER", "PROVIDER");       // +0 blocked excluded
        insertUser("BLOCKED", "ADMIN");                  // +0

        Map<String, Object> users = section(dashboard(token), "users");
        assertThat(longValue(users, "active")).isEqualTo(before + 4);
    }

    @Test
    void livestockApprovedCountsOnlyModerationApprovedNotDeleted() {
        String token = adminToken();
        long before = sqlCount("""
                SELECT count(*) FROM livestock_listings
                WHERE deleted_at IS NULL AND moderation_status = 'APPROVED'
                """);

        insertListing("APPROVED", "ACTIVE", false);   // +1
        insertListing("APPROVED", "SOLD", false);     // +1 (sold, but approved)
        insertListing("PENDING", "ACTIVE", false);    // +0
        insertListing("REJECTED", "ACTIVE", false);   // +0
        insertListing("APPROVED", "ACTIVE", true);    // +0 soft-deleted

        Map<String, Object> livestock = section(dashboard(token), "livestock");
        assertThat(longValue(livestock, "approved")).isEqualTo(before + 2);
    }

    @Test
    void livestockSoldCountsOnlySoldNotDeleted() {
        String token = adminToken();
        long before = sqlCount("""
                SELECT count(*) FROM livestock_listings
                WHERE deleted_at IS NULL AND listing_status = 'SOLD'
                """);

        insertListing("APPROVED", "SOLD", false);     // +1
        insertListing("PENDING", "SOLD", false);      // +1 (sold regardless of moderation)
        insertListing("APPROVED", "ACTIVE", false);   // +0
        insertListing("APPROVED", "SOLD", true);      // +0 soft-deleted

        Map<String, Object> livestock = section(dashboard(token), "livestock");
        assertThat(longValue(livestock, "sold")).isEqualTo(before + 2);
    }

    @Test
    void rejectsProvider() {
        String phone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, "Plain", "Provider", null);
        UUID userId = IdentityApiTestSupport.userId(registered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) "
                        + "SELECT ?, id FROM roles WHERE name = 'PROVIDER'", userId);
        String token = IdentityApiTestSupport.accessToken(
                IdentityApiTestSupport.login(restTemplate, phone, PASSWORD));

        ResponseEntity<Map> response = restTemplate.exchange(
                DASHBOARD_PATH, HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(token)), Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    @SuppressWarnings("unchecked")
    void recentActivityItemHasNoMetadataKeys() {
        Auth admin = newAdmin();
        UUID adminId = admin.userId();
        String token = IdentityApiTestSupport.accessToken(
                IdentityApiTestSupport.login(restTemplate, admin.phone(), PASSWORD));
        jdbcTemplate.update(
                """
                INSERT INTO moderation_actions
                    (id, moderator_id, target_id, target_type, action_type, reason, metadata, created_at)
                VALUES (?, ?, ?, 'VETERINARIAN_PROFILE', 'APPROVE', 'm06 metadata probe',
                        '{"previousStatus":"PENDING","newStatus":"APPROVED"}'::jsonb,
                        CURRENT_TIMESTAMP + INTERVAL '1 day')
                """,
                UUID.randomUUID(), adminId, UUID.randomUUID());

        Map<String, Object> recent = (Map<String, Object>) dashboard(token).get("recentActivity");
        var actions = (java.util.List<Map<String, Object>>) recent.get("actions");

        assertThat(actions).isNotEmpty();
        // Newest (the probe above) is first; DTO must expose exactly the audit
        // summary fields and never the stored metadata map.
        assertThat(actions.getFirst().keySet()).containsExactlyInAnyOrderElementsOf(
                Set.of("id", "targetType", "targetId", "actionType", "reason", "moderatorId", "createdAt"));
        assertThat(actions.getFirst()).containsEntry("reason", "m06 metadata probe");
    }

    // ---------------- dashboard call ----------------

    private Map<String, Object> dashboard(String token) {
        ResponseEntity<Map> response = restTemplate.exchange(
                DASHBOARD_PATH, HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(token)), Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return IdentityApiTestSupport.data(response);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> section(Map<String, Object> data, String key) {
        return (Map<String, Object>) data.get(key);
    }

    private int longValue(Map<String, Object> section, String key) {
        return ((Number) section.get(key)).intValue();
    }

    private long sqlCount(String sql) {
        Long value = jdbcTemplate.queryForObject(sql, Long.class);
        return value == null ? 0L : value;
    }

    // ---------------- fixtures ----------------

    private record Auth(UUID userId, String phone) {
    }

    private Auth newAdmin() {
        String phone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, "Dashboard", "Admin", null);
        UUID userId = IdentityApiTestSupport.userId(registered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = 'ADMIN'",
                userId);
        return new Auth(userId, phone);
    }

    private String adminToken() {
        Auth admin = newAdmin();
        return IdentityApiTestSupport.accessToken(
                IdentityApiTestSupport.login(restTemplate, admin.phone(), PASSWORD));
    }

    private UUID insertUser(String accountStatus, String... roleNames) {
        UUID id = UUID.randomUUID();
        String phone = "+9989" + ThreadLocalRandom.current().nextLong(10_000_000L, 99_999_999L);
        jdbcTemplate.update(
                """
                INSERT INTO users (id, phone_number, password_hash, first_name, last_name,
                                   account_status, created_at, updated_at)
                VALUES (?, ?, ?, 'M06', 'Fixture', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                """,
                id, phone, "$2a$12$abcdefghijklmnopqrstuvwxyz012345678901234567890123456789",
                accountStatus);
        for (String role : roleNames) {
            jdbcTemplate.update(
                    "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?",
                    id, role);
        }
        return id;
    }

    private void insertListing(String moderationStatus, String listingStatus, boolean deleted) {
        UUID regionId = jdbcTemplate.queryForObject(
                "SELECT id FROM regions ORDER BY code LIMIT 1", UUID.class);
        UUID districtId = jdbcTemplate.queryForObject(
                "SELECT id FROM districts ORDER BY code LIMIT 1", UUID.class);
        if (deleted) {
            jdbcTemplate.update(
                    """
                    INSERT INTO livestock_listings
                        (id, owner_user_id, title, description, livestock_type, gender, price,
                         region_id, district_id, contact_phone, moderation_status, listing_status, deleted_at)
                    VALUES (?, ?, 'M06 listing', 'M06 fixture', 'CATTLE', 'MALE', 1000,
                            ?, ?, '+998901112233', ?, ?, CURRENT_TIMESTAMP)
                    """,
                    UUID.randomUUID(), insertUser("ACTIVE", "USER"), regionId, districtId,
                    moderationStatus, listingStatus);
        } else {
            jdbcTemplate.update(
                    """
                    INSERT INTO livestock_listings
                        (id, owner_user_id, title, description, livestock_type, gender, price,
                         region_id, district_id, contact_phone, moderation_status, listing_status)
                    VALUES (?, ?, 'M06 listing', 'M06 fixture', 'CATTLE', 'MALE', 1000,
                            ?, ?, '+998901112233', ?, ?)
                    """,
                    UUID.randomUUID(), insertUser("ACTIVE", "USER"), regionId, districtId,
                    moderationStatus, listingStatus);
        }
    }
}
