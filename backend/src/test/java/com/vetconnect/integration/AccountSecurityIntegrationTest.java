package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.error;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.refresh;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshCookie;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static com.vetconnect.integration.IdentityApiTestSupport.userId;
import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.identity.application.RefreshTokenGenerator;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;

/**
 * R2 account security: authenticated password change and the forgot/reset
 * token lifecycle against the real PostgreSQL-backed application and the
 * development file delivery channel.
 */
@TestPropertySource(properties = {
        "vetconnect.security.password-reset.delivery=file",
        "vetconnect.security.password-reset.dev-outbox=build/test-password-reset-outbox",
        "vetconnect.security.password-reset.frontend-base-url=http://localhost:5173",
        "vetconnect.security.password-reset.token-ttl=PT30M"
})
class AccountSecurityIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";
    private static final String NEW_PASSWORD = "NewPassword456";
    private static final Path OUTBOX = Path.of("build/test-password-reset-outbox");

    @Autowired
    private ApiTestClient restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void clearOutbox() throws IOException {
        if (!Files.exists(OUTBOX)) {
            return;
        }
        try (var paths = Files.walk(OUTBOX)) {
            paths.sorted(Comparator.reverseOrder())
                    .filter(path -> !path.equals(OUTBOX))
                    .forEach(path -> {
                        try {
                            Files.deleteIfExists(path);
                        } catch (IOException ex) {
                            throw new IllegalStateException(ex);
                        }
                    });
        }
    }

    // ---------------- change password ----------------

    @Test
    void changePasswordRevokesSessionsAndRotatesTheStoredHash() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Change", "Password", null);
        UUID id = userId(registered);
        String cookie = refreshCookie(registered);

        ResponseEntity<Map> changed = changePassword(
                accessToken(registered), PASSWORD, NEW_PASSWORD, NEW_PASSWORD);

        assertThat(changed.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        String storedHash = jdbcTemplate.queryForObject(
                "SELECT password_hash FROM users WHERE id = ?::uuid", String.class, id.toString());
        assertThat(storedHash).isNotEqualTo(NEW_PASSWORD);
        assertThat(passwordEncoder.matches(NEW_PASSWORD, storedHash)).isTrue();

        assertThat(login(restTemplate, phone, PASSWORD).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(login(restTemplate, phone, NEW_PASSWORD).getStatusCode())
                .isEqualTo(HttpStatus.OK);

        // Every refresh token of the account is revoked, so the pre-change
        // cookie cannot mint a new session.
        ResponseEntity<Map> refreshAfterChange = refresh(restTemplate, cookie);
        assertThat(refreshAfterChange.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void changePasswordRejectsAnIncorrectCurrentPassword() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Wrong", "Current", null);

        ResponseEntity<Map> changed = changePassword(
                accessToken(registered), "WrongPassword1", NEW_PASSWORD, NEW_PASSWORD);

        assertThat(changed.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(error(changed)).containsEntry("code", "INVALID_CURRENT_PASSWORD");
    }

    @Test
    void changePasswordRejectsAWeakPassword() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Weak", "Password", null);

        ResponseEntity<Map> changed = changePassword(
                accessToken(registered), PASSWORD, "short", "short");

        assertThat(changed.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(error(changed)).containsEntry("code", "VALIDATION_ERROR");
    }

    @Test
    void changePasswordRejectsAConfirmationMismatch() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Mismatch", "Password", null);

        ResponseEntity<Map> changed = changePassword(
                accessToken(registered), PASSWORD, NEW_PASSWORD, "DifferentPassword456");

        assertThat(changed.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(error(changed)).containsEntry("code", "PASSWORD_CONFIRMATION_MISMATCH");
    }

    @Test
    void changePasswordRequiresAuthentication() {
        ResponseEntity<Map> changed = restTemplate.exchange(
                "/api/v1/users/me/password",
                HttpMethod.PUT,
                new HttpEntity<>(
                        Map.of(
                                "currentPassword", PASSWORD,
                                "newPassword", NEW_PASSWORD,
                                "confirmPassword", NEW_PASSWORD),
                        IdentityApiTestSupport.jsonHeaders()),
                Map.class);

        assertThat(changed.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    // ---------------- forgot password ----------------

    @Test
    void forgotPasswordStoresOnlyTheHashAndDeliversTheRawToken() throws IOException {
        String email = uniqueEmail();
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Forgot", "Existing", email);
        UUID id = userId(registered);

        ResponseEntity<Map> response = forgotPassword(email);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(response.getBody()).isNull();

        Map<String, Object> row = jdbcTemplate.queryForMap(
                "SELECT token_hash, expires_at, consumed_at FROM password_reset_tokens "
                        + "WHERE user_id = ?::uuid",
                id.toString());
        String rawToken = latestResetToken(id);
        assertThat(row.get("token_hash")).isEqualTo(RefreshTokenGenerator.hash(rawToken));
        assertThat(row.get("token_hash")).isNotEqualTo(rawToken);
        assertThat(row.get("consumed_at")).isNull();
        assertThat(((Timestamp) row.get("expires_at")).toInstant()).isAfter(Instant.now());
    }

    @Test
    void forgotPasswordForAnUnknownAddressIsIndistinguishable() {
        String email = uniqueEmail();

        ResponseEntity<Map> response = forgotPassword(email);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(response.getBody()).isNull();
        Integer count = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM password_reset_tokens t "
                        + "JOIN users u ON u.id = t.user_id WHERE u.email = ?",
                Integer.class,
                email);
        assertThat(count).isZero();
    }

    @Test
    void forgotPasswordInvalidatesThePreviousOutstandingToken() throws IOException {
        String email = uniqueEmail();
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Repeat", "Forgot", email);
        UUID id = userId(registered);

        forgotPassword(email);
        forgotPassword(email);

        Integer outstanding = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM password_reset_tokens "
                        + "WHERE user_id = ?::uuid AND consumed_at IS NULL",
                Integer.class,
                id.toString());
        assertThat(outstanding).isEqualTo(1);
    }

    // ---------------- reset password ----------------

    @Test
    void resetPasswordConsumesTheTokenAndRevokesSessions() throws IOException {
        String phone = randomPhone();
        String email = uniqueEmail();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Reset", "Success", email);
        UUID id = userId(registered);
        String cookie = refreshCookie(registered);
        forgotPassword(email);
        String rawToken = latestResetToken(id);

        ResponseEntity<Map> reset = resetPassword(rawToken, NEW_PASSWORD, NEW_PASSWORD);

        assertThat(reset.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(passwordEncoder.matches(
                NEW_PASSWORD,
                jdbcTemplate.queryForObject(
                        "SELECT password_hash FROM users WHERE id = ?::uuid",
                        String.class,
                        id.toString()))).isTrue();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT consumed_at FROM password_reset_tokens WHERE user_id = ?::uuid",
                Timestamp.class,
                id.toString())).isNotNull();

        assertThat(login(restTemplate, phone, PASSWORD).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(login(restTemplate, phone, NEW_PASSWORD).getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(refresh(restTemplate, cookie).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void resetPasswordRejectsAReusedToken() throws IOException {
        String email = uniqueEmail();
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Reuse", "Token", email);
        forgotPassword(email);
        String rawToken = latestResetToken(userId(registered));

        assertThat(resetPassword(rawToken, NEW_PASSWORD, NEW_PASSWORD).getStatusCode())
                .isEqualTo(HttpStatus.NO_CONTENT);

        ResponseEntity<Map> second = resetPassword(rawToken, "AnotherPass789", "AnotherPass789");
        assertThat(second.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(error(second)).containsEntry("code", "INVALID_PASSWORD_RESET_TOKEN");
    }

    @Test
    void resetPasswordRejectsAnUnknownToken() {
        ResponseEntity<Map> reset = resetPassword(
                "not-a-real-token", NEW_PASSWORD, NEW_PASSWORD);

        assertThat(reset.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(error(reset)).containsEntry("code", "INVALID_PASSWORD_RESET_TOKEN");
    }

    @Test
    void resetPasswordRejectsAnExpiredToken() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Expired", "Token", uniqueEmail());
        UUID id = userId(registered);
        String rawToken = "expired-token-" + UUID.randomUUID();
        jdbcTemplate.update(
                "INSERT INTO password_reset_tokens "
                        + "(id, user_id, token_hash, expires_at, created_at) "
                        + "VALUES (?::uuid, ?::uuid, ?, ?, now())",
                UUID.randomUUID().toString(),
                id.toString(),
                RefreshTokenGenerator.hash(rawToken),
                Timestamp.from(Instant.now().minusSeconds(60)));

        ResponseEntity<Map> reset = resetPassword(rawToken, NEW_PASSWORD, NEW_PASSWORD);

        assertThat(reset.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(error(reset)).containsEntry("code", "INVALID_PASSWORD_RESET_TOKEN");
    }

    @Test
    void resetPasswordRejectsWeakPasswordsAndMismatches() throws IOException {
        String email = uniqueEmail();
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Reset", "Validation", email);
        forgotPassword(email);
        String rawToken = latestResetToken(userId(registered));

        ResponseEntity<Map> weak = resetPassword(rawToken, "short", "short");
        assertThat(weak.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(error(weak)).containsEntry("code", "VALIDATION_ERROR");

        ResponseEntity<Map> mismatch = resetPassword(rawToken, NEW_PASSWORD, "OtherPass789");
        assertThat(mismatch.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(error(mismatch)).containsEntry("code", "PASSWORD_CONFIRMATION_MISMATCH");
    }

    @Test
    void concurrentResetsOfOneTokenCannotBothSucceed() throws Exception {
        String email = uniqueEmail();
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Concurrent", "Token", email);
        forgotPassword(email);
        String rawToken = latestResetToken(userId(registered));

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<HttpStatus>> futures = List.of(
                    executor.submit(() -> resetConcurrently(rawToken, ready, start)),
                    executor.submit(() -> resetConcurrently(rawToken, ready, start)));
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            List<HttpStatus> statuses = List.of(
                    futures.get(0).get(30, TimeUnit.SECONDS),
                    futures.get(1).get(30, TimeUnit.SECONDS));
            assertThat(statuses).containsExactlyInAnyOrder(
                    HttpStatus.NO_CONTENT, HttpStatus.BAD_REQUEST);
        } finally {
            executor.shutdownNow();
        }
    }

    private HttpStatus resetConcurrently(
            String rawToken, CountDownLatch ready, CountDownLatch start) throws InterruptedException {
        ready.countDown();
        start.await();
        return HttpStatus.valueOf(
                resetPassword(rawToken, NEW_PASSWORD, NEW_PASSWORD).getStatusCode().value());
    }

    // ---------------- helpers ----------------

    private ResponseEntity<Map> changePassword(
            String token, String currentPassword, String newPassword, String confirmPassword) {
        return restTemplate.exchange(
                "/api/v1/users/me/password",
                HttpMethod.PUT,
                new HttpEntity<>(
                        Map.of(
                                "currentPassword", currentPassword,
                                "newPassword", newPassword,
                                "confirmPassword", confirmPassword),
                        bearer(token)),
                Map.class);
    }

    private ResponseEntity<Map> forgotPassword(String email) {
        return restTemplate.exchange(
                "/api/v1/auth/forgot-password",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("email", email), IdentityApiTestSupport.jsonHeaders()),
                Map.class);
    }

    private ResponseEntity<Map> resetPassword(
            String token, String newPassword, String confirmPassword) {
        return restTemplate.exchange(
                "/api/v1/auth/reset-password",
                HttpMethod.POST,
                new HttpEntity<>(
                        Map.of(
                                "token", token,
                                "newPassword", newPassword,
                                "confirmPassword", confirmPassword),
                        IdentityApiTestSupport.jsonHeaders()),
                Map.class);
    }

    private String latestResetToken(UUID userId) throws IOException {
        try (var files = Files.list(OUTBOX)) {
            Path file = files
                    .filter(path -> path.getFileName().toString().contains(userId.toString()))
                    .max(Comparator.comparingLong(path -> path.toFile().lastModified()))
                    .orElseThrow();
            String content = Files.readString(file);
            int index = content.lastIndexOf("token=");
            return content.substring(index + "token=".length()).trim();
        }
    }

    private static String uniqueEmail() {
        return "r2-" + UUID.randomUUID() + "@example.com";
    }
}
