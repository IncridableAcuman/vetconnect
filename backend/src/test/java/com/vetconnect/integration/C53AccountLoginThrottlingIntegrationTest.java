package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.error;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.identity.application.RefreshTokenGenerator;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Phase C5.3.2: account-level brute-force protection. Defaults under test are
 * maxFailures=5, first lock 5 minutes. Every test uses a fresh random phone so
 * the shared PostgreSQL container carries no state between tests.
 */
class C53AccountLoginThrottlingIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";
    private static final int MAX_FAILURES = 5;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void fiveFailedAttemptsLockAccountAndCorrectPasswordStaysRejected() {
        String phone = randomPhone();
        register(restTemplate, phone, PASSWORD, "Lock", "Account", null);

        for (int attempt = 1; attempt <= MAX_FAILURES; attempt++) {
            ResponseEntity<Map> failed = login(restTemplate, phone, "WrongPassword" + attempt);
            assertThat(failed.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
            assertThat(error(failed)).containsEntry("code", "INVALID_CREDENTIALS");
        }

        assertThat(lockedUntil(phone)).isNotNull().isAfter(Instant.now());
        assertThat(jdbcTemplate.queryForObject(
                "SELECT consecutive_lockouts FROM login_throttles WHERE account_key = ?",
                Integer.class,
                accountKey(phone))).isEqualTo(1);

        // The correct password is still rejected while the lock is active and the
        // response is indistinguishable from a wrong password.
        ResponseEntity<Map> correctDuringLock = login(restTemplate, phone, PASSWORD);
        assertThat(correctDuringLock.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(error(correctDuringLock)).containsEntry("code", "INVALID_CREDENTIALS");
    }

    @Test
    void cooldownExpiryRestoresLogin() {
        String phone = randomPhone();
        register(restTemplate, phone, PASSWORD, "Cooldown", "Expiry", null);

        for (int attempt = 1; attempt <= MAX_FAILURES; attempt++) {
            login(restTemplate, phone, "WrongPassword" + attempt);
        }
        assertThat(lockedUntil(phone)).isNotNull();

        // Deterministically move the lock into the past instead of sleeping.
        jdbcTemplate.update(
                "UPDATE login_throttles SET locked_until = ? WHERE account_key = ?",
                Timestamp.from(Instant.now().minusSeconds(60)),
                accountKey(phone));

        ResponseEntity<Map> recovered = login(restTemplate, phone, PASSWORD);
        assertThat(recovered.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(throttleRowCount(phone)).as("successful login clears state").isZero();
    }

    @Test
    void successfulLoginResetsFailureCounter() {
        String phone = randomPhone();
        register(restTemplate, phone, PASSWORD, "Reset", "Counter", null);

        for (int attempt = 1; attempt <= 3; attempt++) {
            login(restTemplate, phone, "WrongPassword" + attempt);
        }
        assertThat(login(restTemplate, phone, PASSWORD).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(throttleRowCount(phone)).isZero();

        // Four new failures after the reset must not lock (counter restarted).
        for (int attempt = 1; attempt <= MAX_FAILURES - 1; attempt++) {
            login(restTemplate, phone, "WrongPassword" + attempt);
        }
        assertThat(lockedUntil(phone)).isNull();
    }

    @Test
    void unknownAndExistingAccountsAreIndistinguishable() {
        String existing = randomPhone();
        register(restTemplate, existing, PASSWORD, "Known", "Account", null);
        String unknown = randomPhone();

        ResponseEntity<Map> existingError = login(restTemplate, existing, "WrongPassword1");
        ResponseEntity<Map> unknownError = login(restTemplate, unknown, "WrongPassword1");

        assertThat(existingError.getStatusCode()).isEqualTo(unknownError.getStatusCode());
        assertThat(error(existingError)).isEqualTo(error(unknownError));

        // Drive both into a lock and compare the locked responses too.
        for (int attempt = 2; attempt <= MAX_FAILURES; attempt++) {
            login(restTemplate, existing, "WrongPassword" + attempt);
            login(restTemplate, unknown, "WrongPassword" + attempt);
        }
        ResponseEntity<Map> existingLocked = login(restTemplate, existing, PASSWORD);
        ResponseEntity<Map> unknownLocked = login(restTemplate, unknown, PASSWORD);

        assertThat(existingLocked.getStatusCode()).isEqualTo(unknownLocked.getStatusCode());
        assertThat(error(existingLocked)).isEqualTo(error(unknownLocked));
    }

    @Test
    void concurrentFailuresAreCountedAtomically() throws Exception {
        String phone = randomPhone();
        register(restTemplate, phone, PASSWORD, "Atomic", "Failures", null);

        int concurrency = MAX_FAILURES;
        CyclicBarrier barrier = new CyclicBarrier(concurrency);
        ExecutorService pool = Executors.newFixedThreadPool(concurrency);
        try {
            List<Future<ResponseEntity<Map>>> futures = new ArrayList<>();
            for (int i = 0; i < concurrency; i++) {
                int attempt = i;
                futures.add(pool.submit(() -> {
                    barrier.await(10, TimeUnit.SECONDS);
                    return login(restTemplate, phone, "WrongPassword" + attempt);
                }));
            }
            List<ResponseEntity<Map>> responses = new ArrayList<>();
            for (Future<ResponseEntity<Map>> future : futures) {
                responses.add(future.get(30, TimeUnit.SECONDS));
            }

            assertThat(responses.stream().filter(r -> r.getStatusCode().is5xxServerError()).count())
                    .isZero();
            assertThat(responses).allSatisfy(response ->
                    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED));
        } finally {
            pool.shutdownNow();
        }

        // Exactly one lockout from exactly five serialized increments.
        assertThat(lockedUntil(phone)).isNotNull().isAfter(Instant.now());
        Map<String, Object> row = jdbcTemplate.queryForMap(
                "SELECT failed_attempts, consecutive_lockouts FROM login_throttles WHERE account_key = ?",
                accountKey(phone));
        assertThat(row.get("consecutive_lockouts")).isEqualTo(1);
        assertThat(row.get("failed_attempts")).isEqualTo(0);
    }

    private String accountKey(String phone) {
        return RefreshTokenGenerator.hash(phone);
    }

    private Instant lockedUntil(String phone) {
        List<Timestamp> rows = jdbcTemplate.queryForList(
                "SELECT locked_until FROM login_throttles WHERE account_key = ?",
                Timestamp.class,
                accountKey(phone));
        if (rows.isEmpty() || rows.get(0) == null) {
            return null;
        }
        return rows.get(0).toInstant();
    }

    private int throttleRowCount(String phone) {
        return jdbcTemplate.queryForObject(
                "SELECT count(*) FROM login_throttles WHERE account_key = ?",
                Integer.class,
                accountKey(phone));
    }
}
