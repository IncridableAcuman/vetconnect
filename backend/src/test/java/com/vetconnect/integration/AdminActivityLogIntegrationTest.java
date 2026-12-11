package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * M06.5 admin activity log: authorization, filters, pagination, sorting,
 * metadata sanitization and actor display lookup on PostgreSQL 16.
 */
class AdminActivityLogIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String BASE = "/api/v1/admin/activity-log";
    private static final String ADMIN_PASSWORD = "AdminPassword1";

    @Autowired private TestRestTemplate restTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private PasswordEncoder passwordEncoder;

    @Test
    void guestIsRejected() {
        assertThat(get(null, BASE).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void nonAdminIsRejected() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), "Password123", "Regular", "User", null);
        assertThat(get(accessToken(registered), BASE).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void adminCanListEventsWithActorDisplay() {
        Admin admin = admin();
        UUID actor = insertUser("Dilshod", "Rahimov");
        UUID target = UUID.randomUUID();
        insertEvent(actor, AdminAuditTargetType.USER, target, AdminAuditAction.BLOCK_USER,
                "fraud", "{\"previousStatus\":\"ACTIVE\",\"newStatus\":\"BLOCKED\"}",
                Instant.parse("2026-01-01T10:00:00Z"));

        ResponseEntity<Map> response = get(admin.token(), BASE + "?actorId=" + actor);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);

        List<Map<String, Object>> items = items(response);
        assertThat(items).hasSize(1);
        Map<String, Object> item = items.getFirst();
        assertThat(item).containsEntry("actorId", actor.toString())
                .containsEntry("action", "BLOCK_USER")
                .containsEntry("targetType", "USER")
                .containsEntry("targetId", target.toString());
        assertThat((String) item.get("occurredAt")).startsWith("2026-01-01T10:00:00");
        @SuppressWarnings("unchecked")
        Map<String, Object> actorView = (Map<String, Object>) item.get("actor");
        assertThat(actorView)
                .containsEntry("firstName", "Dilshod")
                .containsEntry("lastName", "Rahimov");
        assertThat(item.keySet()).doesNotContain("reason");
        assertThat(response.getBody().toString()).doesNotContain("password", "token");
    }

    @Test
    void paginationIsServerSideAndBounded() {
        Admin admin = admin();
        UUID actor = insertUser("Page", "Actor");
        for (int i = 0; i < 3; i++) {
            insertEvent(actor, AdminAuditTargetType.USER, UUID.randomUUID(),
                    AdminAuditAction.APPROVE, null, "{}",
                    Instant.parse("2026-01-0" + (i + 1) + "T10:00:00Z"));
        }

        ResponseEntity<Map> first = get(admin.token(), BASE + "?actorId=" + actor + "&page=0&size=2");
        assertThat(data(first)).containsEntry("totalElements", 3)
                .containsEntry("size", 2)
                .containsEntry("hasNext", true);
        assertThat(items(first)).hasSize(2);

        ResponseEntity<Map> second = get(admin.token(), BASE + "?actorId=" + actor + "&page=1&size=2");
        assertThat(items(second)).hasSize(1);

        ResponseEntity<Map> oversized = get(admin.token(), BASE + "?size=1000");
        assertThat(data(oversized)).containsEntry("size", 100);
    }

    @Test
    void sortingIsWhitelistedAndStable() {
        Admin admin = admin();
        UUID actor = insertUser("Sort", "Actor");
        insertEvent(actor, AdminAuditTargetType.USER, UUID.randomUUID(),
                AdminAuditAction.APPROVE, null, "{}", Instant.parse("2026-01-01T10:00:00Z"));
        insertEvent(actor, AdminAuditTargetType.USER, UUID.randomUUID(),
                AdminAuditAction.REJECT, "not acceptable", "{}", Instant.parse("2026-02-01T10:00:00Z"));

        ResponseEntity<Map> ascending =
                get(admin.token(), BASE + "?actorId=" + actor + "&sort=createdAt,asc");
        assertThat(items(ascending).getFirst()).containsEntry("action", "APPROVE");

        ResponseEntity<Map> descending =
                get(admin.token(), BASE + "?actorId=" + actor + "&sort=createdAt,desc");
        assertThat(items(descending).getFirst()).containsEntry("action", "REJECT");

        assertThat(get(admin.token(), BASE + "?sort=password,desc").getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(get(admin.token(), BASE + "?sort=createdAt,sideways").getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void actionTargetTypeActorAndDateFiltersCombine() {
        Admin admin = admin();
        UUID actor = insertUser("Filter", "Actor");
        UUID target = UUID.randomUUID();
        insertEvent(actor, AdminAuditTargetType.USER, target,
                AdminAuditAction.BLOCK_USER, "one", "{}", Instant.parse("2026-01-01T10:00:00Z"));
        insertEvent(actor, AdminAuditTargetType.USER, target,
                AdminAuditAction.UNBLOCK_USER, null, "{}", Instant.parse("2026-02-01T10:00:00Z"));
        insertEvent(actor, AdminAuditTargetType.LIVESTOCK_LISTING, UUID.randomUUID(),
                AdminAuditAction.BLOCK_USER, "two", "{}", Instant.parse("2026-03-01T10:00:00Z"));

        assertThat(items(get(admin.token(),
                BASE + "?actorId=" + actor + "&action=BLOCK_USER"))).hasSize(2);
        assertThat(items(get(admin.token(),
                BASE + "?actorId=" + actor + "&targetType=LIVESTOCK_LISTING"))).hasSize(1);
        assertThat(items(get(admin.token(),
                BASE + "?actorId=" + actor + "&targetId=" + target))).hasSize(2);
        assertThat(items(get(admin.token(),
                BASE + "?actorId=" + actor + "&from=2026-01-15&to=2026-02-15"))).hasSize(1);
        assertThat(items(get(admin.token(),
                BASE + "?actorId=" + actor + "&action=BLOCK_USER&targetType=USER")))
                .hasSize(1);
    }

    @Test
    void invalidDateRangeAndValueAreRejected() {
        Admin admin = admin();
        assertThat(get(admin.token(), BASE + "?from=2026-03-01&to=2026-01-01").getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(get(admin.token(), BASE + "?from=not-a-date").getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void unsafeLegacyMetadataIsSanitizedOnRead() {
        Admin admin = admin();
        UUID actor = insertUser("Legacy", "Actor");
        insertEvent(actor, AdminAuditTargetType.USER, UUID.randomUUID(),
                AdminAuditAction.BLOCK_USER, "legacy", 
                "{\"previousStatus\":\"ACTIVE\",\"password\":\"hunter2\","
                        + "\"newStatus\":\"BLOCKED\",\"token\":\"abc\"}",
                Instant.parse("2026-01-01T10:00:00Z"));

        Map<String, Object> item = items(get(admin.token(), BASE + "?actorId=" + actor)).getFirst();
        @SuppressWarnings("unchecked")
        Map<String, Object> metadata = (Map<String, Object>) item.get("metadata");
        assertThat(metadata)
                .containsEntry("previousStatus", "ACTIVE")
                .containsEntry("newStatus", "BLOCKED")
                .doesNotContainKeys("password", "token");
    }

    @Test
    void activityLogExposesNoMutationEndpoint() {
        Admin admin = admin();
        ResponseEntity<Map> response = restTemplate.exchange(
                BASE, HttpMethod.POST, new HttpEntity<>(bearer(admin.token())), Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.METHOD_NOT_ALLOWED);
    }

    @Test
    void sortingByActionAndTargetTypeIsApplied() {
        Admin admin = admin();
        UUID actor = insertUser("SortFields", "Actor");
        insertEvent(actor, AdminAuditTargetType.USER, UUID.randomUUID(),
                AdminAuditAction.APPROVE, null, "{}", Instant.parse("2026-01-01T10:00:00Z"));
        insertEvent(actor, AdminAuditTargetType.LIVESTOCK_LISTING, UUID.randomUUID(),
                AdminAuditAction.REJECT, "not acceptable", "{}", Instant.parse("2026-02-01T10:00:00Z"));
        insertEvent(actor, AdminAuditTargetType.USER, UUID.randomUUID(),
                AdminAuditAction.BLOCK_USER, "policy breach", "{}", Instant.parse("2026-03-01T10:00:00Z"));

        ResponseEntity<Map> actionAsc = get(admin.token(),
                BASE + "?actorId=" + actor + "&sort=action,asc");
        assertThat(items(actionAsc).getFirst()).containsEntry("action", "APPROVE");
        assertThat(items(actionAsc).getLast()).containsEntry("action", "REJECT");

        ResponseEntity<Map> actionDesc = get(admin.token(),
                BASE + "?actorId=" + actor + "&sort=action,desc");
        assertThat(items(actionDesc).getFirst()).containsEntry("action", "REJECT");

        ResponseEntity<Map> targetAsc = get(admin.token(),
                BASE + "?actorId=" + actor + "&sort=targetType,asc");
        assertThat(items(targetAsc).getFirst()).containsEntry("targetType", "LIVESTOCK_LISTING");

        ResponseEntity<Map> targetDesc = get(admin.token(),
                BASE + "?actorId=" + actor + "&sort=targetType,desc");
        assertThat(items(targetDesc).getFirst()).containsEntry("targetType", "USER");
    }

    @Test
    void negativePageAndZeroSizeAreClamped() {
        Admin admin = admin();
        UUID actor = insertUser("Clamp", "Actor");
        insertEvent(actor, AdminAuditTargetType.USER, UUID.randomUUID(),
                AdminAuditAction.APPROVE, null, "{}", Instant.parse("2026-01-01T10:00:00Z"));

        ResponseEntity<Map> clamped = get(admin.token(),
                BASE + "?actorId=" + actor + "&page=-1&size=0");
        assertThat(clamped.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(clamped)).containsEntry("page", 0).containsEntry("size", 1);
        assertThat(items(clamped)).hasSize(1);
    }

    // ------------------------------------------------------------- helpers

    private record Admin(UUID userId, String token) { }

    private Admin admin() {
        UUID adminId = insertUser("Platform", "Admin");
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = 'ADMIN'",
                adminId);
        String phone = jdbcTemplate.queryForObject(
                "SELECT phone_number FROM users WHERE id = ?", String.class, adminId);
        ResponseEntity<Map> loggedIn = login(restTemplate, phone, ADMIN_PASSWORD);
        return new Admin(adminId, accessToken(loggedIn));
    }

    private UUID insertUser(String firstName, String lastName) {
        UUID id = UUID.randomUUID();
        jdbcTemplate.update(
                """
                INSERT INTO users (id, phone_number, email, password_hash,
                                   first_name, last_name, account_status)
                VALUES (?, ?, NULL, ?, ?, ?, 'ACTIVE')
                """,
                id, randomPhone(), passwordEncoder.encode(ADMIN_PASSWORD), firstName, lastName);
        return id;
    }

    private void insertEvent(
            UUID actorId,
            AdminAuditTargetType targetType,
            UUID targetId,
            AdminAuditAction action,
            String reason,
            String metadataJson,
            Instant occurredAt
    ) {
        jdbcTemplate.update(
                """
                INSERT INTO moderation_actions
                    (id, moderator_id, target_type, target_id, action_type,
                     reason, metadata, created_at)
                VALUES (?, ?, ?, ?, ?, ?, CAST(? AS jsonb), ?)
                """,
                UUID.randomUUID(), actorId, targetType.name(), targetId, action.name(),
                reason, metadataJson, Timestamp.from(occurredAt));
    }

    private ResponseEntity<Map> get(String token, String path) {
        return restTemplate.exchange(
                path, HttpMethod.GET,
                new HttpEntity<>(token == null ? null : bearer(token)), Map.class);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> data(ResponseEntity<Map> response) {
        return (Map<String, Object>) response.getBody().get("data");
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> items(ResponseEntity<Map> response) {
        return (List<Map<String, Object>>) data(response).get("items");
    }
}
