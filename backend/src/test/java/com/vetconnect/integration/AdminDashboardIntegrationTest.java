package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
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
 * M06.1 admin dashboard integration: authorization and real PostgreSQL counts.
 *
 * <p>Counts are asserted as deltas against a baseline captured at the start of
 * the test, because the shared PostgreSQL container accumulates rows from other
 * integration suites. This proves the dashboard reflects the database without
 * depending on a pristine schema.
 */
class AdminDashboardIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";
    private static final String DASHBOARD_PATH = "/api/v1/admin/dashboard";
    private static final String ANALYTICS_PATH = "/api/v1/admin/dashboard/analytics";

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void rejectsGuest() {
        ResponseEntity<Map> response = restTemplate.getForEntity(DASHBOARD_PATH, Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void rejectsNonAdmin() {
        String phone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, "Plain", "User", null);
        String token = IdentityApiTestSupport.accessToken(registered);

        ResponseEntity<Map> response = restTemplate.exchange(
                DASHBOARD_PATH,
                HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(token)),
                Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void returnsRealCountsGroupedByModuleAndStatus() {
        Auth admin = admin();
        UUID owner = insertUser();

        Counts before = counts();

        UUID pendingVetUser = insertUser();
        insertVeterinaryProfile(pendingVetUser, "PENDING");
        insertVeterinaryProfile(insertUser(), "PENDING");
        insertVeterinaryProfile(insertUser(), "APPROVED");
        insertVeterinaryProfile(insertUser(), "REJECTED");

        insertPharmacyBranch(insertUser(), "PENDING");
        insertPharmacyBranch(insertUser(), "APPROVED");
        insertPharmacyBranch(insertUser(), "REJECTED");

        insertLivestockListing(insertUser(), "PENDING", "ACTIVE");
        insertLivestockListing(insertUser(), "PENDING", "ACTIVE");
        insertLivestockListing(insertUser(), "APPROVED", "ACTIVE");
        insertLivestockListing(insertUser(), "REJECTED", "ACTIVE");
        insertLivestockListing(insertUser(), "APPROVED", "SOLD");

        insertProviderApplication(owner, "PENDING");
        insertProviderApplication(owner, "APPROVED");
        insertProviderApplication(insertUser(), "REJECTED");
        insertProviderApplication(insertUser(), "APPROVED");

        ResponseEntity<Map> response = restTemplate.exchange(
                DASHBOARD_PATH,
                HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(admin.token())),
                Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);

        Map<String, Object> data = IdentityApiTestSupport.data(response);
        Map<String, Object> users = section(data, "users");
        Map<String, Object> veterinary = section(data, "veterinary");
        Map<String, Object> pharmacy = section(data, "pharmacy");
        Map<String, Object> livestock = section(data, "livestock");
        Map<String, Object> applications = section(data, "providerApplications");

        assertThat(longValue(users, "total")).isEqualTo(before.users() + 14);
        assertThat(longValue(users, "adminRole")).isEqualTo(before.adminRole());
        assertThat(longValue(users, "providerRole")).isEqualTo(before.providerRole());
        assertThat(longValue(users, "blocked")).isEqualTo(before.blocked());

        assertThat(longValue(veterinary, "total")).isEqualTo(before.vetTotal() + 4);
        assertThat(longValue(veterinary, "pending")).isEqualTo(before.vetPending() + 2);
        assertThat(longValue(veterinary, "approved")).isEqualTo(before.vetApproved() + 1);
        assertThat(longValue(veterinary, "rejected")).isEqualTo(before.vetRejected() + 1);

        assertThat(longValue(pharmacy, "total")).isEqualTo(before.pharmacyTotal() + 3);
        assertThat(longValue(pharmacy, "pending")).isEqualTo(before.pharmacyPending() + 1);
        assertThat(longValue(pharmacy, "approved")).isEqualTo(before.pharmacyApproved() + 1);
        assertThat(longValue(pharmacy, "rejected")).isEqualTo(before.pharmacyRejected() + 1);

        assertThat(longValue(livestock, "total")).isEqualTo(before.livestockTotal() + 5);
        assertThat(longValue(livestock, "pendingModeration")).isEqualTo(before.livestockPending() + 2);
        assertThat(longValue(livestock, "active")).isEqualTo(before.livestockActive() + 4);
        assertThat(longValue(livestock, "rejected")).isEqualTo(before.livestockRejected() + 1);

        assertThat(longValue(applications, "total")).isEqualTo(before.appTotal() + 4);
        assertThat(longValue(applications, "pending")).isEqualTo(before.appPending() + 1);
        assertThat(longValue(applications, "approved")).isEqualTo(before.appApproved() + 2);
        assertThat(longValue(applications, "rejected")).isEqualTo(before.appRejected() + 1);
    }

    @Test
    void recentActivityIsNewestFirstAndLimitedToTen() {
        Auth admin = admin();
        List<UUID> inserted = new ArrayList<>();

        for (int i = 0; i < 11; i++) {
            UUID id = UUID.randomUUID();
            inserted.add(id);
            jdbcTemplate.update(
                    """
                    INSERT INTO moderation_actions
                        (id, moderator_id, target_id, target_type, action_type, reason, metadata, created_at)
                    VALUES (?, ?, ?, 'USER', 'BLOCK_USER', 'dashboard ordering probe', '{}'::jsonb,
                            CURRENT_TIMESTAMP + (? * INTERVAL '1 minute'))
                    """,
                    id,
                    admin.userId(),
                    UUID.randomUUID(),
                    i);
        }

        ResponseEntity<Map> response = restTemplate.exchange(
                DASHBOARD_PATH,
                HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(admin.token())),
                Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);

        @SuppressWarnings("unchecked")
        Map<String, Object> recent = (Map<String, Object>) IdentityApiTestSupport.data(response)
                .get("recentActivity");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> actions = (List<Map<String, Object>>) recent.get("actions");

        assertThat(actions).hasSize(10);
        assertThat(longValue(recent, "limit")).isEqualTo(10);

        // The newest fixture (i = 10) must be first; the oldest (i = 0) is pushed out.
        List<UUID> returned = actions.stream()
                .map(action -> UUID.fromString((String) action.get("id")))
                .toList();
        List<UUID> expected = inserted.subList(1, 11).reversed();

        assertThat(returned).isEqualTo(expected);
        assertThat(actions.getFirst()).containsEntry("targetType", "USER");
        assertThat(actions.getFirst()).containsEntry("actionType", "BLOCK_USER");
    }

    @Test
    void analyticsRejectsGuest() {
        ResponseEntity<Map> response = restTemplate.getForEntity(ANALYTICS_PATH, Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void analyticsAggregatesRealRowsInsideTheRequestedRange() {
        Auth admin = admin();
        String today = java.time.LocalDate.now(java.time.ZoneOffset.UTC).toString();
        String yesterday = java.time.LocalDate.now(java.time.ZoneOffset.UTC)
                .minusDays(1).toString();

        Map<String, Object> before = analytics(admin.token(), yesterday, today);

        insertUser();
        insertUser();
        insertProviderApplication(insertUser(), "PENDING");
        insertLivestockListing(insertUser(), "PENDING", "ACTIVE");
        for (int i = 0; i < 2; i++) {
            jdbcTemplate.update(
                    """
                    INSERT INTO moderation_actions
                        (id, moderator_id, target_id, target_type, action_type, reason, metadata, created_at)
                    VALUES (?, ?, ?, 'USER', 'BLOCK_USER', 'analytics probe', '{}'::jsonb, CURRENT_TIMESTAMP)
                    """,
                    UUID.randomUUID(), admin.userId(), UUID.randomUUID());
        }

        Map<String, Object> after = analytics(admin.token(), yesterday, today);

        // 2 direct users + the owners created for the application and listing.
        assertThat(sumSeries(after, "userRegistrations"))
                .isEqualTo(sumSeries(before, "userRegistrations") + 4);
        assertThat(sumSeries(after, "providerApplications"))
                .isEqualTo(sumSeries(before, "providerApplications") + 1);
        assertThat(sumSeries(after, "livestockListings"))
                .isEqualTo(sumSeries(before, "livestockListings") + 1);

        @SuppressWarnings("unchecked")
        Map<String, Object> activityAfter = (Map<String, Object>) after.get("activity");
        @SuppressWarnings("unchecked")
        Map<String, Object> activityBefore = (Map<String, Object>) before.get("activity");
        assertThat(longValue(activityAfter, "total"))
                .isEqualTo(longValue(activityBefore, "total") + 2);
        assertThat(sumSeries(activityAfter, "series"))
                .isEqualTo(sumSeries(activityBefore, "series") + 2);
    }

    @Test
    void analyticsDefaultsToThirtyDaysAndRejectsInvalidRanges() {
        Auth admin = admin();

        ResponseEntity<Map> response = restTemplate.exchange(
                ANALYTICS_PATH,
                HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(admin.token())),
                Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        @SuppressWarnings("unchecked")
        Map<String, Object> range = (Map<String, Object>) IdentityApiTestSupport.data(response)
                .get("range");
        assertThat(longValue(range, "days")).isEqualTo(30);
        java.time.LocalDate to = java.time.LocalDate.parse(range.get("to").toString());
        assertThat(range.get("from")).isEqualTo(to.minusDays(29).toString());

        ResponseEntity<Map> reversed = restTemplate.exchange(
                ANALYTICS_PATH + "?from=2026-12-10&to=2026-12-01",
                HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(admin.token())),
                Map.class);
        assertThat(reversed.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        ResponseEntity<Map> tooLong = restTemplate.exchange(
                ANALYTICS_PATH + "?from=2024-01-01&to=2026-12-01",
                HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(admin.token())),
                Map.class);
        assertThat(tooLong.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> analytics(String token, String from, String to) {
        ResponseEntity<Map> response = restTemplate.exchange(
                ANALYTICS_PATH + "?from=" + from + "&to=" + to,
                HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(token)),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return IdentityApiTestSupport.data(response);
    }

    @SuppressWarnings("unchecked")
    private long sumSeries(Map<String, Object> parent, String key) {
        List<Map<String, Object>> points = (List<Map<String, Object>>) parent.get(key);
        return points.stream().mapToLong(point -> longValue(point, "count")).sum();
    }

    // ---------------- fixtures ----------------

    private record Auth(UUID userId, String token) {
    }

    private Auth admin() {
        String phone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, "Dashboard", "Admin", null);
        UUID userId = IdentityApiTestSupport.userId(registered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = 'ADMIN'",
                userId);
        ResponseEntity<Map> login = IdentityApiTestSupport.login(restTemplate, phone, PASSWORD);
        return new Auth(userId, IdentityApiTestSupport.accessToken(login));
    }

    private UUID insertUser() {
        UUID id = UUID.randomUUID();
        String phone = "+9989" + ThreadLocalRandom.current().nextLong(10_000_000L, 99_999_999L);
        jdbcTemplate.update(
                """
                INSERT INTO users (id, phone_number, password_hash, first_name, last_name,
                                   account_status, created_at, updated_at)
                VALUES (?, ?, ?, 'Dashboard', 'Fixture', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                """,
                id, phone, "$2a$12$abcdefghijklmnopqrstuvwxyz012345678901234567890123456789");
        return id;
    }

    private UUID regionId() {
        return jdbcTemplate.queryForObject("SELECT id FROM regions ORDER BY code LIMIT 1", UUID.class);
    }

    private UUID districtId() {
        return jdbcTemplate.queryForObject(
                "SELECT id FROM districts ORDER BY code LIMIT 1", UUID.class);
    }

    private void insertVeterinaryProfile(UUID userId, String status) {
        jdbcTemplate.update(
                """
                INSERT INTO veterinarian_profiles
                    (id, user_id, first_name, last_name, professional_title, specialization,
                     experience_years, phone, region_id, district_id, address, approval_status)
                VALUES (?, ?, 'Dash', 'Vet', 'Veterinarian', 'Surgery', 5, '+998901112233', ?, ?, 'Tashkent', ?)
                """,
                UUID.randomUUID(), userId, regionId(), districtId(), status);
    }

    private void insertPharmacyBranch(UUID providerUserId, String status) {
        jdbcTemplate.update(
                """
                INSERT INTO pharmacy_branches
                    (id, provider_user_id, name, phone, region_id, district_id, address,
                     working_hours, approval_status)
                VALUES (?, ?, 'Dash Pharmacy', '+998901112233', ?, ?, 'Tashkent', '09:00-18:00', ?)
                """,
                UUID.randomUUID(), providerUserId, regionId(), districtId(), status);
    }

    private void insertLivestockListing(UUID ownerId, String moderationStatus, String listingStatus) {
        jdbcTemplate.update(
                """
                INSERT INTO livestock_listings
                    (id, owner_user_id, title, description, livestock_type, gender, price,
                     region_id, district_id, contact_phone, moderation_status, listing_status)
                VALUES (?, ?, 'Dash listing', 'Dashboard fixture', 'CATTLE', 'MALE', 1000,
                        ?, ?, '+998901112233', ?, ?)
                """,
                UUID.randomUUID(), ownerId, regionId(), districtId(), moderationStatus, listingStatus);
    }

    private void insertProviderApplication(UUID userId, String status) {
        jdbcTemplate.update(
                """
                INSERT INTO provider_applications (id, user_id, status, application_note)
                VALUES (?, ?, ?, 'Dashboard fixture')
                """,
                UUID.randomUUID(), userId, status);
    }

    private Counts counts() {
        return new Counts(
                count("SELECT count(*) FROM users"),
                count("SELECT count(*) FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE r.name = 'ADMIN'"),
                count("SELECT count(*) FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE r.name = 'PROVIDER'"),
                count("SELECT count(*) FROM users WHERE account_status = 'BLOCKED'"),
                count("SELECT count(*) FROM veterinarian_profiles WHERE deleted_at IS NULL"),
                count("SELECT count(*) FROM veterinarian_profiles WHERE deleted_at IS NULL AND approval_status = 'PENDING'"),
                count("SELECT count(*) FROM veterinarian_profiles WHERE deleted_at IS NULL AND approval_status = 'APPROVED'"),
                count("SELECT count(*) FROM veterinarian_profiles WHERE deleted_at IS NULL AND approval_status = 'REJECTED'"),
                count("SELECT count(*) FROM pharmacy_branches WHERE deleted_at IS NULL"),
                count("SELECT count(*) FROM pharmacy_branches WHERE deleted_at IS NULL AND approval_status = 'PENDING'"),
                count("SELECT count(*) FROM pharmacy_branches WHERE deleted_at IS NULL AND approval_status = 'APPROVED'"),
                count("SELECT count(*) FROM pharmacy_branches WHERE deleted_at IS NULL AND approval_status = 'REJECTED'"),
                count("SELECT count(*) FROM livestock_listings WHERE deleted_at IS NULL"),
                count("SELECT count(*) FROM livestock_listings WHERE deleted_at IS NULL AND moderation_status = 'PENDING'"),
                count("SELECT count(*) FROM livestock_listings WHERE deleted_at IS NULL AND listing_status = 'ACTIVE'"),
                count("SELECT count(*) FROM livestock_listings WHERE deleted_at IS NULL AND moderation_status = 'REJECTED'"),
                count("SELECT count(*) FROM provider_applications"),
                count("SELECT count(*) FROM provider_applications WHERE status = 'PENDING'"),
                count("SELECT count(*) FROM provider_applications WHERE status = 'APPROVED'"),
                count("SELECT count(*) FROM provider_applications WHERE status = 'REJECTED'"));
    }

    private long count(String sql) {
        return jdbcTemplate.queryForObject(sql, Long.class);
    }

    private int longValue(Map<String, Object> section, String key) {
        return ((Number) section.get(key)).intValue();
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> section(Map<String, Object> data, String key) {
        return (Map<String, Object>) data.get(key);
    }

    private record Counts(
            long users,
            long adminRole,
            long providerRole,
            long blocked,
            long vetTotal,
            long vetPending,
            long vetApproved,
            long vetRejected,
            long pharmacyTotal,
            long pharmacyPending,
            long pharmacyApproved,
            long pharmacyRejected,
            long livestockTotal,
            long livestockPending,
            long livestockActive,
            long livestockRejected,
            long appTotal,
            long appPending,
            long appApproved,
            long appRejected
    ) {
    }
}
