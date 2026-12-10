package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.data;
import static com.vetconnect.integration.IdentityApiTestSupport.error;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static com.vetconnect.integration.IdentityApiTestSupport.userId;
import static org.assertj.core.api.Assertions.assertThat;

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
 * M06.3 admin provider-application review: authorization, list/detail, search,
 * filters, pagination, approval/rejection, audit and state transitions.
 */
class AdminProviderApplicationIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";
    private static final String ADMIN_PASSWORD = "AdminPassword1";
    private static final String BASE = "/api/v1/admin/identity/provider-applications";

    @Autowired private TestRestTemplate restTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private PasswordEncoder passwordEncoder;

    @Test
    void guestIsRejected() {
        assertThat(get(null, BASE).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(get(null, BASE + "/" + UUID.randomUUID()).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void nonAdminIsRejected() {
        Session user = user();
        UUID applicationId = submit(user.token());

        assertThat(get(user.token(), BASE).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(get(user.token(), BASE + "/" + applicationId).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(post(user.token(), BASE + "/" + applicationId + "/approve", null)
                .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void adminCanListAndInspectAnApplication() {
        Admin admin = admin();
        String marker = "detail-" + UUID.randomUUID();
        Session applicant = userWithEmail(marker + "@example.uz");
        UUID applicationId = submit(applicant.token());

        ResponseEntity<Map> list = get(admin.token(), BASE + "?q={q}&page=0&size=10", marker);
        assertThat(list.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<Map<String, Object>> items = items(list);
        assertThat(items).hasSize(1);
        assertThat(items.getFirst()).containsEntry("id", applicationId.toString())
                .containsEntry("status", "PENDING");
        @SuppressWarnings("unchecked")
        Map<String, Object> applicantView = (Map<String, Object>) items.getFirst().get("applicant");
        assertThat(applicantView)
                .containsEntry("userId", applicant.userId().toString())
                .containsEntry("email", marker + "@example.uz");
        assertThat(applicantView.keySet())
                .doesNotContain("passwordHash", "password", "token", "refreshToken");

        ResponseEntity<Map> detail = get(admin.token(), BASE + "/" + applicationId);
        assertThat(detail.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(detail)).containsEntry("id", applicationId.toString());
        assertThat(detail.getBody().toString()).doesNotContain("password", "token");
    }

    @Test
    void searchStatusFilterAndPaginationWork() {
        Admin admin = admin();
        String marker = "page-" + UUID.randomUUID();
        UUID first = submit(userWithEmail(marker + "-1@example.uz").token());
        UUID second = submit(userWithEmail(marker + "-2@example.uz").token());
        UUID third = submit(userWithEmail(marker + "-3@example.uz").token());

        ResponseEntity<Map> pageOne = get(
                admin.token(), BASE + "?q={q}&page=0&size=2&sort=createdAt,asc", marker);
        assertThat(data(pageOne)).containsEntry("totalElements", 3)
                .containsEntry("size", 2)
                .containsEntry("hasNext", true);
        assertThat(items(pageOne)).hasSize(2);

        ResponseEntity<Map> pageTwo = get(
                admin.token(), BASE + "?q={q}&page=1&size=2&sort=createdAt,asc", marker);
        assertThat(items(pageTwo)).hasSize(1);
        assertThat(java.util.stream.Stream.concat(
                        items(pageOne).stream(), items(pageTwo).stream())
                .map(item -> item.get("id"))
                .toList())
                .containsExactlyInAnyOrder(
                        first.toString(), second.toString(), third.toString());

        approve(admin.token(), first);
        ResponseEntity<Map> approvedOnly = get(
                admin.token(), BASE + "?q={q}&status=APPROVED&page=0&size=10", marker);
        assertThat(items(approvedOnly)).extracting(item -> item.get("id"))
                .containsExactly(first.toString());
        ResponseEntity<Map> pendingOnly = get(
                admin.token(), BASE + "?q={q}&status=PENDING&page=0&size=10", marker);
        assertThat(items(pendingOnly)).extracting(item -> item.get("id"))
                .containsExactlyInAnyOrder(second.toString(), third.toString());

        assertThat(get(admin.token(), BASE + "?sort=password,desc").getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(get(admin.token(), BASE + "?status=BOGUS").getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void approvalGrantsProviderRoleAndAuditsExactlyOnce() {
        Admin admin = admin();
        Session applicant = user();
        UUID applicationId = submit(applicant.token());

        ResponseEntity<Map> approved = approve(admin.token(), applicationId);
        assertThat(approved.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(approved)).containsEntry("status", "APPROVED")
                .containsEntry("reviewedBy", admin.userId().toString());

        assertThat(providerRoleCount(applicant.userId())).isEqualTo(1);
        assertThat(auditCount(applicationId)).isEqualTo(1);
        Map<String, Object> audit = jdbcTemplate.queryForMap(
                "SELECT moderator_id, target_type, action_type, metadata::text AS metadata "
                        + "FROM moderation_actions WHERE target_id = ?", applicationId);
        assertThat(audit.get("moderator_id")).isEqualTo(admin.userId());
        assertThat(audit.get("target_type")).isEqualTo("PROVIDER_APPLICATION");
        assertThat(audit.get("action_type")).isEqualTo("APPROVE");
        assertThat((String) audit.get("metadata"))
                .contains("previousStatus").contains("PENDING")
                .contains("newStatus").contains("APPROVED");

        ResponseEntity<Map> repeated = approve(admin.token(), applicationId);
        assertThat(repeated.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(error(repeated)).containsEntry("code", "INVALID_STATE_TRANSITION");
        assertThat(auditCount(applicationId)).isEqualTo(1);
    }

    @Test
    void rejectionRequiresReasonAndAuditsExactlyOnce() {
        Admin admin = admin();
        UUID applicationId = submit(user().token());

        ResponseEntity<Map> missing = post(
                admin.token(), BASE + "/" + applicationId + "/reject", Map.of("reason", "  "));
        assertThat(missing.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(auditCount(applicationId)).isZero();

        ResponseEntity<Map> rejected = post(
                admin.token(), BASE + "/" + applicationId + "/reject",
                Map.of("reason", "  documents are incomplete  "));
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(rejected)).containsEntry("status", "REJECTED")
                .containsEntry("rejectionReason", "documents are incomplete");
        assertThat(auditCount(applicationId)).isEqualTo(1);

        ResponseEntity<Map> approveAfterReject = approve(admin.token(), applicationId);
        assertThat(approveAfterReject.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    void unknownApplicationReturnsNotFound() {
        Admin admin = admin();
        assertThat(get(admin.token(), BASE + "/" + UUID.randomUUID()).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(approve(admin.token(), UUID.randomUUID()).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void adminCannotReviewOwnApplication() {
        Admin admin = admin();
        UUID applicationId = UUID.randomUUID();
        jdbcTemplate.update(
                """
                INSERT INTO provider_applications (id, user_id, status, application_note)
                VALUES (?, ?, 'PENDING', 'self review')
                """,
                applicationId, admin.userId());

        ResponseEntity<Map> response = approve(admin.token(), applicationId);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(error(response)).containsEntry("code", "CANNOT_REVIEW_OWN_APPLICATION");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT status FROM provider_applications WHERE id = ?", String.class, applicationId))
                .isEqualTo("PENDING");
        assertThat(auditCount(applicationId)).isZero();
    }

    // ------------------------------------------------------------- helpers

    private record Session(UUID userId, String token) { }

    private record Admin(UUID userId, String token) { }

    private Session user() {
        return userWithEmail(null);
    }

    private Session userWithEmail(String email) {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Provider", "Applicant", email);
        return new Session(userId(registered), accessToken(registered));
    }

    private Admin admin() {
        String phone = randomPhone();
        UUID adminId = UUID.randomUUID();
        jdbcTemplate.update(
                """
                INSERT INTO users (id, phone_number, email, password_hash,
                                   first_name, last_name, account_status)
                VALUES (?, ?, NULL, ?, 'Platform', 'Admin', 'ACTIVE')
                """,
                adminId, phone, passwordEncoder.encode(ADMIN_PASSWORD));
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = 'ADMIN'",
                adminId);
        ResponseEntity<Map> loggedIn = login(restTemplate, phone, ADMIN_PASSWORD);
        return new Admin(adminId, accessToken(loggedIn));
    }

    private UUID submit(String token) {
        ResponseEntity<Map> response = restTemplate.exchange(
                "/api/v1/users/me/provider-applications",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("applicationNote", "integration test"), bearer(token)),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString((String) data(response).get("id"));
    }

    private ResponseEntity<Map> get(String token, String path, Object... variables) {
        return restTemplate.exchange(
                path, HttpMethod.GET, new HttpEntity<>(token == null ? null : bearer(token)),
                Map.class, variables);
    }

    private ResponseEntity<Map> post(String token, String path, Object body) {
        return restTemplate.exchange(
                path, HttpMethod.POST,
                new HttpEntity<>(body, bearer(token)), Map.class);
    }

    private ResponseEntity<Map> approve(String token, UUID applicationId) {
        return post(token, BASE + "/" + applicationId + "/approve", null);
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> items(ResponseEntity<Map> response) {
        return (List<Map<String, Object>>) data(response).get("items");
    }

    private int providerRoleCount(UUID userId) {
        return jdbcTemplate.queryForObject(
                """
                SELECT count(*) FROM user_roles ur
                JOIN roles r ON r.id = ur.role_id
                WHERE ur.user_id = ? AND r.name = 'PROVIDER'
                """, Integer.class, userId);
    }

    private int auditCount(UUID applicationId) {
        return jdbcTemplate.queryForObject(
                "SELECT count(*) FROM moderation_actions WHERE target_id = ?",
                Integer.class, applicationId);
    }
}
