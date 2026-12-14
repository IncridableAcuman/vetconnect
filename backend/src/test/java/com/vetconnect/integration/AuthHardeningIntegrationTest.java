package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.error;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.logout;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.refresh;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshCookie;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static com.vetconnect.integration.IdentityApiTestSupport.userId;
import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.identity.application.RefreshTokenCleanupService;
import com.vetconnect.identity.application.RefreshTokenGenerator;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Phase C5.3 hardening proofs against real PostgreSQL 16: logout family
 * revocation under concurrency, account-level login throttling, absolute
 * session lifetime and batched refresh-token cleanup.
 */
class AuthHardeningIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";
    private static final Pattern MAX_AGE_PATTERN = Pattern.compile("Max-Age=(\\d+)");

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private RefreshTokenCleanupService cleanupService;

    // --- logout / family revocation ----------------------------------------

    @Test
    void logoutRevokesTheWholeFamilyButKeepsIndependentSessions() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(restTemplate, phone, PASSWORD, "Logout", "Family", null);
        UUID ownerId = userId(registered);
        String first = refreshCookie(registered);

        ResponseEntity<Map> secondLogin = login(restTemplate, phone, PASSWORD);
        String independent = refreshCookie(secondLogin);

        String second = refreshCookie(refresh(restTemplate, first));
        String third = refreshCookie(refresh(restTemplate, second));
        UUID familyId = familyId(first);

        assertThat(logout(restTemplate, first).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(activeInFamily(familyId)).isZero();
        assertThat(refresh(restTemplate, third).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        // Independent family of the same user is untouched.
        assertThat(refresh(restTemplate, independent).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(activeInFamily(familyId(independent))).isEqualTo(1);

        // Repeated logout is idempotent.
        assertThat(logout(restTemplate, first).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(logout(restTemplate, null).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE user_id = ? AND family_id = ? AND revoked_at IS NULL",
                Integer.class, ownerId, familyId)).isZero();
    }

    @Test
    void concurrentRefreshAndLogoutLeaveNoActiveDescendantAndNoServerError() throws Exception {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Race", "Logout", null);
        String cookie = refreshCookie(registered);
        UUID familyId = familyId(cookie);

        List<ResponseEntity<Map>> responses = runConcurrently(2, index ->
                index == 0 ? refresh(restTemplate, cookie) : logout(restTemplate, cookie));

        assertThat(responses).noneMatch(r -> r.getStatusCode().is5xxServerError());
        assertThat(activeInFamily(familyId)).isZero();
        assertThat(refresh(restTemplate, cookie).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void concurrentLogoutsOfTheSameFamilyDoNotDeadlock() throws Exception {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Double", "Logout", null);
        String first = refreshCookie(registered);
        String second = refreshCookie(refresh(restTemplate, first));
        UUID familyId = familyId(first);

        List<ResponseEntity<Map>> responses = runConcurrently(2, index ->
                logout(restTemplate, index == 0 ? first : second));

        assertThat(responses).allMatch(r -> r.getStatusCode() == HttpStatus.NO_CONTENT);
        assertThat(activeInFamily(familyId)).isZero();
    }

    @Test
    void fiveWayMixedRefreshAndLogoutBurstHasNoServerErrors() throws Exception {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Burst", "Mixed", null);
        String cookie = refreshCookie(registered);
        UUID familyId = familyId(cookie);

        List<ResponseEntity<Map>> responses = runConcurrently(5, index ->
                index % 2 == 0 ? refresh(restTemplate, cookie) : logout(restTemplate, cookie));

        assertThat(responses).noneMatch(r -> r.getStatusCode().is5xxServerError());
        assertThat(activeInFamily(familyId)).isZero();
    }

    // --- account-level login throttling ------------------------------------

    @Test
    void accountThrottleLocksThenRecoversAfterCooldownAndResetsOnSuccess() {
        String phone = randomPhone();
        register(restTemplate, phone, PASSWORD, "Throttle", "Recovery", null);

        for (int attempt = 1; attempt <= 5; attempt++) {
            ResponseEntity<Map> failed = login(restTemplate, phone, "WrongPassword1");
            assertThat(failed.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
            assertThat(error(failed)).containsEntry("code", "INVALID_CREDENTIALS");
        }

        // Correct password during the cooldown is still refused.
        ResponseEntity<Map> duringLock = login(restTemplate, phone, PASSWORD);
        assertThat(duringLock.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(error(duringLock)).containsEntry("code", "INVALID_CREDENTIALS");

        String accountKey = accountKey(phone);
        assertThat(accountKey).hasSize(64).matches("[0-9a-f]{64}").isNotEqualTo(phone);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT locked_until IS NOT NULL FROM login_throttles WHERE account_key = ?",
                Boolean.class, accountKey)).isTrue();

        // Simulate the cooldown elapsing without sleeping.
        jdbcTemplate.update("UPDATE login_throttles SET locked_until = ? WHERE account_key = ?",
                Timestamp.from(Instant.now().minusSeconds(1)), accountKey);

        assertThat(login(restTemplate, phone, PASSWORD).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT count(*) FROM login_throttles WHERE account_key = ?",
                Integer.class, accountKey)).isZero();
    }

    @Test
    void accountThrottleCountsConcurrentFailuresAtomically() throws Exception {
        String phone = randomPhone();
        register(restTemplate, phone, PASSWORD, "Atomic", "Throttle", null);

        List<ResponseEntity<Map>> responses = runConcurrently(5, index ->
                login(restTemplate, phone, "WrongPassword" + index));

        assertThat(responses).noneMatch(r -> r.getStatusCode().is5xxServerError());
        assertThat(responses).allMatch(r -> r.getStatusCode() == HttpStatus.UNAUTHORIZED);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT locked_until IS NOT NULL FROM login_throttles WHERE account_key = ?",
                Boolean.class, accountKey(phone))).isTrue();
        assertThat(login(restTemplate, phone, PASSWORD).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void accountThrottleDoesNotRevealWhetherTheAccountExists() {
        String known = randomPhone();
        register(restTemplate, known, PASSWORD, "Known", "Account", null);
        String unknown = randomPhone();

        ResponseEntity<Map> knownLast = null;
        ResponseEntity<Map> unknownLast = null;
        for (int attempt = 1; attempt <= 5; attempt++) {
            knownLast = login(restTemplate, known, "WrongPassword1");
            unknownLast = login(restTemplate, unknown, "WrongPassword1");
        }

        assertThat(knownLast.getStatusCode()).isEqualTo(unknownLast.getStatusCode());
        assertThat(error(knownLast)).isEqualTo(error(unknownLast));

        ResponseEntity<Map> knownLocked = login(restTemplate, known, PASSWORD);
        ResponseEntity<Map> unknownLocked = login(restTemplate, unknown, PASSWORD);
        assertThat(knownLocked.getStatusCode()).isEqualTo(unknownLocked.getStatusCode());
        assertThat(error(knownLocked)).isEqualTo(error(unknownLocked));
    }

    // --- absolute session lifetime -----------------------------------------

    @Test
    void rotationInheritsFamilyExpiryAndAnExpiredFamilyCannotRefresh() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Absolute", "Session", null);
        String first = refreshCookie(registered);
        UUID familyId = familyId(first);
        Timestamp familyExpiry = familyExpiresAt(first);

        String second = refreshCookie(refresh(restTemplate, first));
        assertThat(familyExpiresAt(second)).isEqualTo(familyExpiry);
        assertThat(familyExpiry.toInstant()).isAfter(Instant.now().plusSeconds(29 * 86400));

        jdbcTemplate.update("UPDATE refresh_tokens SET family_expires_at = ? WHERE family_id = ?",
                Timestamp.from(Instant.now().minusSeconds(1)), familyId);

        ResponseEntity<Map> rejected = refresh(restTemplate, second);
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(error(rejected)).containsEntry("code", "INVALID_REFRESH_TOKEN");
        assertThat(activeInFamily(familyId)).isZero();
    }

    @Test
    void rotationNearAbsoluteExpiryCapsTheCookieMaxAge() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Cookie", "Cap", null);
        String first = refreshCookie(registered);
        UUID familyId = familyId(first);

        jdbcTemplate.update("UPDATE refresh_tokens SET family_expires_at = ? WHERE family_id = ?",
                Timestamp.from(Instant.now().plusSeconds(60)), familyId);

        ResponseEntity<Map> rotated = refresh(restTemplate, first);
        assertThat(rotated.getStatusCode()).isEqualTo(HttpStatus.OK);

        String setCookie = rotated.getHeaders().getFirst("Set-Cookie");
        Matcher matcher = MAX_AGE_PATTERN.matcher(setCookie);
        assertThat(matcher.find()).as("Max-Age present in %s", setCookie).isTrue();
        long maxAge = Long.parseLong(matcher.group(1));
        assertThat(maxAge).isBetween(1L, 60L);
    }

    // --- cleanup -----------------------------------------------------------

    @Test
    void cleanupDeletesOnlyDeadFamiliesAndIsIdempotent() {
        ResponseEntity<Map> active = register(
                restTemplate, randomPhone(), PASSWORD, "Active", "Keep", null);
        UUID activeFamily = familyId(refreshCookie(active));

        ResponseEntity<Map> dead = register(
                restTemplate, randomPhone(), PASSWORD, "Dead", "Delete", null);
        UUID deadFamily = familyId(refreshCookie(dead));
        jdbcTemplate.update("UPDATE refresh_tokens SET family_expires_at = ? WHERE family_id = ?",
                Timestamp.from(Instant.now().minusSeconds(8 * 86400)), deadFamily);

        assertThat(cleanupService.cleanupExpired(Instant.now())).isGreaterThan(0);

        assertThat(countInFamily(activeFamily)).isGreaterThan(0);
        assertThat(countInFamily(deadFamily)).isZero();
        assertThat(cleanupService.cleanupExpired(Instant.now())).isZero();
    }

    @Test
    void cleanupConcurrentWithRefreshKeepsTheActiveSession() throws Exception {
        ResponseEntity<Map> active = register(
                restTemplate, randomPhone(), PASSWORD, "Concurrent", "Cleanup", null);
        String cookie = refreshCookie(active);
        UUID activeFamily = familyId(cookie);

        ResponseEntity<Map> dead = register(
                restTemplate, randomPhone(), PASSWORD, "Concurrent", "Dead", null);
        UUID deadFamily = familyId(refreshCookie(dead));
        jdbcTemplate.update("UPDATE refresh_tokens SET family_expires_at = ? WHERE family_id = ?",
                Timestamp.from(Instant.now().minusSeconds(8 * 86400)), deadFamily);

        CyclicBarrier barrier = new CyclicBarrier(2);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<ResponseEntity<Map>> rotate = pool.submit(() -> {
                barrier.await(10, TimeUnit.SECONDS);
                return refresh(restTemplate, cookie);
            });
            Future<Integer> purge = pool.submit(() -> {
                barrier.await(10, TimeUnit.SECONDS);
                return cleanupService.cleanupExpired(Instant.now());
            });

            assertThat(rotate.get(30, TimeUnit.SECONDS).getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(purge.get(30, TimeUnit.SECONDS)).isGreaterThan(0);
        } finally {
            pool.shutdownNow();
        }

        assertThat(countInFamily(activeFamily)).isGreaterThan(0);
        assertThat(activeInFamily(activeFamily)).isEqualTo(1);
        assertThat(countInFamily(deadFamily)).isZero();
    }

    // --- helpers -----------------------------------------------------------

    private interface IndexedRequest {
        ResponseEntity<Map> execute(int index) throws Exception;
    }

    private List<ResponseEntity<Map>> runConcurrently(int count, IndexedRequest request)
            throws Exception {
        CyclicBarrier barrier = new CyclicBarrier(count);
        ExecutorService pool = Executors.newFixedThreadPool(count);
        try {
            List<Future<ResponseEntity<Map>>> futures = new ArrayList<>();
            for (int index = 0; index < count; index++) {
                final int taskIndex = index;
                futures.add(pool.submit(() -> {
                    barrier.await(10, TimeUnit.SECONDS);
                    return request.execute(taskIndex);
                }));
            }
            List<ResponseEntity<Map>> responses = new ArrayList<>();
            for (Future<ResponseEntity<Map>> future : futures) {
                responses.add(future.get(30, TimeUnit.SECONDS));
            }
            return responses;
        } finally {
            pool.shutdownNow();
        }
    }

    private UUID familyId(String rawToken) {
        return jdbcTemplate.queryForObject(
                "SELECT family_id FROM refresh_tokens WHERE token_hash = ?",
                UUID.class, RefreshTokenGenerator.hash(rawToken));
    }

    private Timestamp familyExpiresAt(String rawToken) {
        return jdbcTemplate.queryForObject(
                "SELECT family_expires_at FROM refresh_tokens WHERE token_hash = ?",
                Timestamp.class, RefreshTokenGenerator.hash(rawToken));
    }

    private int activeInFamily(UUID familyId) {
        return jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE family_id = ? AND revoked_at IS NULL",
                Integer.class, familyId);
    }

    private int countInFamily(UUID familyId) {
        return jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE family_id = ?",
                Integer.class, familyId);
    }

    private String accountKey(String phone) {
        return jdbcTemplate.queryForObject(
                "SELECT account_key FROM login_throttles WHERE account_key = ?",
                String.class, RefreshTokenGenerator.hash(phone));
    }
}
