package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;

import com.vetconnect.identity.application.PasswordResetDelivery;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

/**
 * R1 admin user lifecycle: create, role management and admin-initiated password
 * reset on PostgreSQL 16. Reuses the public reset completion endpoint.
 */
class AdminUserLifecycleIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";
    private static final String USERS_PATH = "/api/v1/admin/users";

    @Autowired private ApiTestClient restTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;
    @MockitoSpyBean private PasswordResetDelivery passwordResetDelivery;

    private final AtomicReference<String> capturedResetToken = new AtomicReference<>();

    @BeforeEach
    void captureResetTokens() {
        capturedResetToken.set(null);
        doAnswer(invocation -> {
            capturedResetToken.set(invocation.getArgument(1));
            return null;
        }).when(passwordResetDelivery).deliver(any(), any());
    }

    // ------------------------------------------------------------------ create

    @Test
    @SuppressWarnings("unchecked")
    void adminCreatesUserWithRolesAndSafeResponse() {
        String adminToken = adminToken();
        String phone = IdentityApiTestSupport.randomPhone();
        String email = "created-" + UUID.randomUUID() + "@example.uz";

        ResponseEntity<String> raw = restTemplate.exchange(
                USERS_PATH,
                HttpMethod.POST,
                new HttpEntity<>(createBody(phone, PASSWORD, "Created", "Person", email,
                        List.of("USER", "PROVIDER")),
                        IdentityApiTestSupport.bearer(adminToken)),
                String.class);

        assertThat(raw.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String body = raw.getBody() == null ? "" : raw.getBody();
        assertThat(body.toLowerCase()).doesNotContain("password", "$2a$", "passwordhash");
        assertThat(body).doesNotContain(PASSWORD);

        ResponseEntity<Map> response = restTemplate.exchange(
                USERS_PATH,
                HttpMethod.POST,
                new HttpEntity<>(createBody(IdentityApiTestSupport.randomPhone(), PASSWORD,
                        "Second", "Person", null, List.of("USER")),
                        IdentityApiTestSupport.bearer(adminToken)),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        UUID userId = createdUserId(adminToken, phone);
        Map<String, Object> detail = IdentityApiTestSupport.data(
                get(USERS_PATH + "/" + userId, adminToken));
        assertThat(detail).containsEntry("firstName", "Created");
        assertThat(detail).containsEntry("phoneNumber", phone);
        assertThat(detail).containsEntry("accountStatus", "ACTIVE");
        assertThat((List<String>) detail.get("roles"))
                .containsExactlyInAnyOrder("USER", "PROVIDER");
        assertThat(detail.keySet()).doesNotContain("passwordHash", "password");

        String storedHash = jdbcTemplate.queryForObject(
                "SELECT password_hash FROM users WHERE id = ?", String.class, userId);
        assertThat(storedHash).isNotEqualTo(PASSWORD);
        assertThat(storedHash).startsWith("$2");

        ResponseEntity<Map> login = IdentityApiTestSupport.login(restTemplate, phone, PASSWORD);
        assertThat(login.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(IdentityApiTestSupport.userId(login)).isEqualTo(userId);

        assertThat(auditCount(userId, "CREATE_USER")).isEqualTo(1);
        assertThat(auditActor(userId, "CREATE_USER")).isNotNull();
    }

    @Test
    void nonAdminCannotCreateUpdateRolesOrResetPassword() {
        UUID target = registerUser();
        Map<String, Object> createBody = createBody(IdentityApiTestSupport.randomPhone(),
                PASSWORD, "Nope", "Nope", null, List.of("USER"));

        // Guest
        assertThat(post(USERS_PATH, null, createBody).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(patch(USERS_PATH + "/" + target + "/roles", null,
                Map.of("roles", List.of("ADMIN"))).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(post(USERS_PATH + "/" + target + "/password-reset", null, Map.of())
                .getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        // USER and PROVIDER
        String userToken = tokenWithRole("USER");
        String providerToken = tokenWithRole("PROVIDER");
        for (String token : List.of(userToken, providerToken)) {
            assertThat(post(USERS_PATH, token, createBody).getStatusCode())
                    .isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(patch(USERS_PATH + "/" + target + "/roles", token,
                    Map.of("roles", List.of("ADMIN"))).getStatusCode())
                    .isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(post(USERS_PATH + "/" + target + "/password-reset", token, Map.of())
                    .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        }
        assertThat(roleNames(target)).containsExactly("USER");
    }

    @Test
    void duplicatePhoneAndEmailAreRejected() {
        String adminToken = adminToken();
        String phone = IdentityApiTestSupport.randomPhone();
        String email = "dup-" + UUID.randomUUID() + "@example.uz";

        ResponseEntity<Map> first = post(USERS_PATH, adminToken,
                createBody(phone, PASSWORD, "First", "Owner", email, List.of("USER")));
        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ResponseEntity<Map> duplicatePhone = post(USERS_PATH, adminToken,
                createBody(phone, PASSWORD, "Other", "Owner", null, List.of("USER")));
        assertThat(duplicatePhone.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(IdentityApiTestSupport.error(duplicatePhone).get("code"))
                .isEqualTo("PHONE_NUMBER_ALREADY_REGISTERED");

        ResponseEntity<Map> duplicateEmail = post(USERS_PATH, adminToken,
                createBody(IdentityApiTestSupport.randomPhone(), PASSWORD, "Other", "Owner",
                        email, List.of("USER")));
        assertThat(duplicateEmail.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(IdentityApiTestSupport.error(duplicateEmail).get("code"))
                .isEqualTo("EMAIL_ALREADY_REGISTERED");
    }

    @Test
    void invalidCreatePayloadsAndRolesAreRejected() {
        String adminToken = adminToken();

        ResponseEntity<Map> unknownRole = post(USERS_PATH, adminToken,
                createBody(IdentityApiTestSupport.randomPhone(), PASSWORD, "Bad", "Role", null,
                        List.of("SUPERUSER")));
        assertThat(unknownRole.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(IdentityApiTestSupport.error(unknownRole).get("code"))
                .isEqualTo("VALIDATION_ERROR");

        ResponseEntity<Map> emptyRoles = post(USERS_PATH, adminToken,
                createBody(IdentityApiTestSupport.randomPhone(), PASSWORD, "Bad", "Role", null,
                        List.of()));
        assertThat(emptyRoles.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        ResponseEntity<Map> weakPassword = post(USERS_PATH, adminToken,
                createBody(IdentityApiTestSupport.randomPhone(), "short", "Bad", "Pass", null,
                        List.of("USER")));
        assertThat(weakPassword.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        ResponseEntity<Map> badPhone = post(USERS_PATH, adminToken,
                createBody("12345", PASSWORD, "Bad", "Phone", null, List.of("USER")));
        assertThat(badPhone.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    // ------------------------------------------------------------------- roles

    @Test
    @SuppressWarnings("unchecked")
    void adminUpdatesRolesAndUnknownRoleIsRejected() {
        String adminToken = adminToken();
        UUID userId = createUser(adminToken, "USER");

        ResponseEntity<Map> updated = patch(USERS_PATH + "/" + userId + "/roles", adminToken,
                Map.of("roles", List.of("USER", "PROVIDER")));
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat((List<String>) IdentityApiTestSupport.data(updated).get("roles"))
                .containsExactlyInAnyOrder("USER", "PROVIDER");
        assertThat(roleNames(userId)).containsExactlyInAnyOrder("USER", "PROVIDER");
        assertThat(auditCount(userId, "UPDATE_USER_ROLES")).isEqualTo(1);

        ResponseEntity<Map> unknown = patch(USERS_PATH + "/" + userId + "/roles", adminToken,
                Map.of("roles", List.of("ROOT")));
        assertThat(unknown.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(roleNames(userId)).containsExactlyInAnyOrder("USER", "PROVIDER");

        ResponseEntity<Map> empty = patch(USERS_PATH + "/" + userId + "/roles", adminToken,
                Map.of("roles", List.of()));
        assertThat(empty.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        ResponseEntity<Map> unknownUser = patch(
                USERS_PATH + "/" + UUID.randomUUID() + "/roles", adminToken,
                Map.of("roles", List.of("USER")));
        assertThat(unknownUser.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void adminCannotRemoveOwnAdminRole() {
        Session admin = adminSession();

        ResponseEntity<Map> response = patch(
                USERS_PATH + "/" + admin.userId() + "/roles", admin.accessToken(),
                Map.of("roles", List.of("USER")));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(IdentityApiTestSupport.error(response).get("code"))
                .isEqualTo("CANNOT_REMOVE_OWN_ADMIN_ROLE");
        assertThat(roleNames(admin.userId())).contains("ADMIN");
    }

    @Test
    void adminCanRemoveAdminRoleFromAnotherAdminWhenAnotherActiveAdminRemains() {
        Session actor = adminSession();
        Session other = adminSession();

        ResponseEntity<Map> response = patch(
                USERS_PATH + "/" + other.userId() + "/roles", actor.accessToken(),
                Map.of("roles", List.of("USER")));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(roleNames(other.userId())).containsExactly("USER");
        assertThat(roleNames(actor.userId())).contains("ADMIN");
    }

    @Test
    void adminCannotBlockAnotherAdminLastAdminGuards() {
        Session actor = adminSession();
        Session other = adminSession();

        ResponseEntity<Map> response = post(
                USERS_PATH + "/" + other.userId() + "/block", actor.accessToken(),
                Map.of("reason", "should not work"));
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(IdentityApiTestSupport.error(response).get("code"))
                .isEqualTo("ADMIN_ACCOUNT_PROTECTED");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT account_status FROM users WHERE id = ?", String.class, other.userId()))
                .isEqualTo("ACTIVE");
    }

    // ---------------------------------------------------------- password reset

    @Test
    void adminInitiatesResetTokenIsStoredHashedSingleUseAndNotReturned() {
        String adminToken = adminToken();
        String phone = IdentityApiTestSupport.randomPhone();
        String email = "reset-" + UUID.randomUUID() + "@example.uz";
        UUID userId = createdUserIdAfterCreate(adminToken, createBody(phone, PASSWORD,
                "Reset", "Target", email, List.of("USER")));
        assertThat(IdentityApiTestSupport.login(restTemplate, phone, PASSWORD).getStatusCode())
                .isEqualTo(HttpStatus.OK);

        ResponseEntity<String> raw = restTemplate.exchange(
                USERS_PATH + "/" + userId + "/password-reset",
                HttpMethod.POST,
                new HttpEntity<>(Map.of(), IdentityApiTestSupport.bearer(adminToken)),
                String.class);
        assertThat(raw.getStatusCode()).isEqualTo(HttpStatus.OK);
        String rawToken = capturedResetToken.get();
        assertThat(rawToken).isNotBlank();
        assertThat(raw.getBody()).doesNotContain(rawToken);
        assertThat(raw.getBody().toLowerCase()).doesNotContain("token");

        ResponseEntity<Map> response = post(
                USERS_PATH + "/" + userId + "/password-reset", adminToken, Map.of());
        UUID secondUserId = userId;
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        String secondToken = capturedResetToken.get();
        assertThat(secondToken).isNotBlank().isNotEqualTo(rawToken);
        assertThat(IdentityApiTestSupport.data(response).get("userId"))
                .isEqualTo(secondUserId.toString());
        assertThat(IdentityApiTestSupport.data(response).get("expiresAt")).isNotNull();

        String storedHash = jdbcTemplate.queryForObject(
                "SELECT token_hash FROM password_reset_tokens WHERE user_id = ? "
                        + "AND consumed_at IS NULL",
                String.class, userId);
        assertThat(storedHash).isEqualTo(sha256(secondToken)).isNotEqualTo(secondToken);

        // The first token is invalidated when a newer reset is issued.
        assertThat(confirmReset(rawToken, "NewPassword123").getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        String newPassword = "NewPassword123";
        ResponseEntity<Map> confirm = confirmReset(secondToken, newPassword);
        assertThat(confirm.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(IdentityApiTestSupport.login(restTemplate, phone, PASSWORD).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
        // Reset revokes every existing refresh token before any new login.
        assertThat(activeRefreshTokens(userId)).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT password_hash FROM users WHERE id = ?", String.class, userId))
                .startsWith("$2")
                .isNotEqualTo(newPassword);
        assertThat(IdentityApiTestSupport.login(restTemplate, phone, newPassword).getStatusCode())
                .isEqualTo(HttpStatus.OK);

        // Single-use: the consumed token cannot be replayed.
        ResponseEntity<Map> reuse = confirmReset(secondToken, "AnotherPass123");
        assertThat(reuse.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(IdentityApiTestSupport.error(reuse).get("code"))
                .isEqualTo("INVALID_PASSWORD_RESET_TOKEN");
        assertThat(IdentityApiTestSupport.login(restTemplate, phone, newPassword).getStatusCode())
                .isEqualTo(HttpStatus.OK);

        assertThat(auditCount(userId, "RESET_USER_PASSWORD")).isEqualTo(2);
    }

    @Test
    void expiredPasswordResetTokenIsRejected() {
        String adminToken = adminToken();
        String phone = IdentityApiTestSupport.randomPhone();
        UUID userId = createUser(adminToken, "USER");
        // Register a known-password account created by the admin fixture helper.
        ResponseEntity<Map> created = post(USERS_PATH, adminToken,
                createBody(phone, PASSWORD, "Expired", "Token", null, List.of("USER")));
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        UUID createdId = IdentityApiTestSupport.data(created).get("id") == null
                ? null : UUID.fromString((String) IdentityApiTestSupport.data(created).get("id"));
        assertThat(createdId).isNotNull();
        userId = createdId;

        assertThat(post(USERS_PATH + "/" + userId + "/password-reset", adminToken, Map.of())
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        String token = capturedResetToken.get();
        assertThat(token).isNotBlank();

        jdbcTemplate.update(
                "UPDATE password_reset_tokens SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 minute' "
                        + "WHERE user_id = ?",
                userId);

        ResponseEntity<Map> confirm = confirmReset(token, "NewPassword123");
        assertThat(confirm.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(IdentityApiTestSupport.error(confirm).get("code"))
                .isEqualTo("INVALID_PASSWORD_RESET_TOKEN");
        assertThat(IdentityApiTestSupport.login(restTemplate, phone, PASSWORD).getStatusCode())
                .isEqualTo(HttpStatus.OK);
    }

    @Test
    void resetForUnknownUserReturnsNotFound() {
        String adminToken = adminToken();
        assertThat(post(USERS_PATH + "/" + UUID.randomUUID() + "/password-reset",
                adminToken, Map.of()).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void resetTokenResponseAndDatabaseNeverContainPasswordHashInPayload() {
        String adminToken = adminToken();
        UUID userId = createUser(adminToken, "USER");
        ResponseEntity<String> reset = restTemplate.exchange(
                USERS_PATH + "/" + userId + "/password-reset",
                HttpMethod.POST,
                new HttpEntity<>(Map.of(), IdentityApiTestSupport.bearer(adminToken)),
                String.class);
        assertThat(reset.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(reset.getBody().toLowerCase()).doesNotContain("passwordhash", "password");
    }

    // ---------------------------------------------------------------- helpers

    private record Session(UUID userId, String accessToken) { }

    private Session adminSession() {
        String phone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, "Lifecycle", "Admin", null);
        UUID userId = IdentityApiTestSupport.userId(registered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = 'ADMIN'",
                userId);
        ResponseEntity<Map> login = IdentityApiTestSupport.login(restTemplate, phone, PASSWORD);
        return new Session(userId, IdentityApiTestSupport.accessToken(login));
    }

    private String adminToken() {
        return adminSession().accessToken();
    }

    private UUID registerUser() {
        String phone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, "Target", "User", null);
        return IdentityApiTestSupport.userId(registered);
    }

    private String tokenWithRole(String role) {
        String phone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, "Role", "Caller", null);
        UUID userId = IdentityApiTestSupport.userId(registered);
        if (!"USER".equals(role)) {
            jdbcTemplate.update(
                    "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?",
                    userId, role);
        }
        return IdentityApiTestSupport.accessToken(
                IdentityApiTestSupport.login(restTemplate, phone, PASSWORD));
    }

    private Map<String, Object> createBody(
            String phone, String password, String firstName, String lastName,
            String email, List<String> roles) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("phoneNumber", phone);
        body.put("password", password);
        body.put("firstName", firstName);
        body.put("lastName", lastName);
        if (email != null) {
            body.put("email", email);
        }
        body.put("roles", roles);
        return body;
    }

    private UUID createdUserIdAfterCreate(String adminToken, Map<String, Object> body) {
        ResponseEntity<Map> created = post(USERS_PATH, adminToken, body);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString((String) IdentityApiTestSupport.data(created).get("id"));
    }

    private UUID createUser(String adminToken, String... roles) {
        Map<String, Object> body = createBody(IdentityApiTestSupport.randomPhone(), PASSWORD,
                "Lifecycle", "Target", null, List.of(roles));
        return createdUserIdAfterCreate(adminToken, body);
    }

    private UUID createdUserId(String adminToken, String phone) {
        ResponseEntity<Map> list = restTemplate.exchange(
                USERS_PATH + "?q={q}&size=10",
                HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(adminToken)),
                Map.class,
                phone);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> items =
                (List<Map<String, Object>>) IdentityApiTestSupport.data(list).get("items");
        return UUID.fromString((String) items.get(0).get("id"));
    }

    private ResponseEntity<Map> get(String path, String token) {
        return restTemplate.exchange(
                path, HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(token)), Map.class);
    }

    private ResponseEntity<Map> post(String path, String token, Map<String, Object> body) {
        return restTemplate.exchange(
                path, HttpMethod.POST,
                token == null
                        ? new HttpEntity<>(body, IdentityApiTestSupport.jsonHeaders())
                        : new HttpEntity<>(body, IdentityApiTestSupport.bearer(token)),
                Map.class);
    }

    private ResponseEntity<Map> patch(String path, String token, Map<String, Object> body) {
        return restTemplate.exchange(
                path, HttpMethod.PATCH,
                token == null
                        ? new HttpEntity<>(body, IdentityApiTestSupport.jsonHeaders())
                        : new HttpEntity<>(body, IdentityApiTestSupport.bearer(token)),
                Map.class);
    }

    private ResponseEntity<Map> confirmReset(String token, String newPassword) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("token", token);
        body.put("newPassword", newPassword);
        body.put("confirmPassword", newPassword);
        return restTemplate.exchange(
                "/api/v1/auth/reset-password", HttpMethod.POST,
                new HttpEntity<>(body, IdentityApiTestSupport.jsonHeaders()), Map.class);
    }

    private List<String> roleNames(UUID userId) {
        return jdbcTemplate.queryForList(
                "SELECT r.name FROM roles r JOIN user_roles ur ON ur.role_id = r.id "
                        + "WHERE ur.user_id = ? ORDER BY r.name",
                String.class, userId);
    }

    private int activeRefreshTokens(UUID userId) {
        return jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE user_id = ? AND revoked_at IS NULL",
                Integer.class, userId);
    }

    private int auditCount(UUID targetId, String action) {
        return jdbcTemplate.queryForObject(
                "SELECT count(*) FROM moderation_actions WHERE target_id = ? AND action_type = ?",
                Integer.class, targetId, action);
    }

    private UUID auditActor(UUID targetId, String action) {
        return jdbcTemplate.queryForObject(
                "SELECT moderator_id FROM moderation_actions WHERE target_id = ? AND action_type = ?",
                UUID.class, targetId, action);
    }

    private static String sha256(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
