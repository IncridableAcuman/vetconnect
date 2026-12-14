package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.error;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.refresh;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshCookie;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.identity.application.RefreshTokenCleanupService;
import com.vetconnect.identity.application.RefreshTokenGenerator;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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
 * Phase C5.3.3: absolute session lifetime (rotation never extends the family
 * deadline) and batched cleanup of dead families. Cleanup must never touch a
 * live family, must be idempotent, and must not disturb concurrent refresh.
 */
class C53SessionLifetimeAndCleanupIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";
    private static final Duration RETENTION_GRACE = Duration.ofDays(7);

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private RefreshTokenCleanupService cleanupService;

    @Test
    void rotationPreservesFamilyAbsoluteExpiry() {
        ResponseEntity<Map> session = register(
                restTemplate, randomPhone(), PASSWORD, "Absolute", "Lifetime", null);
        String firstCookie = refreshCookie(session);
        UUID family = familyOf(firstCookie);

        Timestamp created = jdbcTemplate.queryForObject(
                "SELECT created_at FROM refresh_tokens WHERE family_id = ?", Timestamp.class, family);
        Timestamp familyExpiry = familyExpiryOf(family);
        // Default absolute lifetime is 30 days from family creation.
        assertThat(Duration.between(created.toInstant(), familyExpiry.toInstant()).toDays())
                .isBetween(29L, 30L);

        String secondCookie = refreshCookie(refresh(restTemplate, firstCookie));
        assertThat(familyExpiryOf(family))
                .as("rotation must not extend the family deadline")
                .isEqualTo(familyExpiry);

        Map<String, Object> replacement = jdbcTemplate.queryForMap(
                "SELECT expires_at, family_expires_at FROM refresh_tokens WHERE token_hash = ?",
                RefreshTokenGenerator.hash(secondCookie));
        assertThat(((Timestamp) replacement.get("expires_at")).toInstant())
                .isBeforeOrEqualTo(((Timestamp) replacement.get("family_expires_at")).toInstant());
    }

    @Test
    void absoluteExpiryRejectsRefreshAndRevokesFamily() {
        ResponseEntity<Map> session = register(
                restTemplate, randomPhone(), PASSWORD, "Expired", "Family", null);
        String firstCookie = refreshCookie(session);
        String secondCookie = refreshCookie(refresh(restTemplate, firstCookie));
        UUID family = familyOf(firstCookie);
        assertThat(activeInFamily(family)).isEqualTo(1);

        jdbcTemplate.update(
                "UPDATE refresh_tokens SET family_expires_at = ? WHERE family_id = ?",
                Timestamp.from(Instant.now().minusSeconds(30)),
                family);

        ResponseEntity<Map> rejected = refresh(restTemplate, secondCookie);
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(error(rejected)).containsEntry("code", "INVALID_REFRESH_TOKEN");
        assertThat(activeInFamily(family)).isZero();

        // Neither the consumed ancestor nor the revoked descendant can revive.
        assertThat(refresh(restTemplate, firstCookie).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void cleanupDeletesOnlyDeadFamiliesAndIsIdempotent() {
        ResponseEntity<Map> live = register(
                restTemplate, randomPhone(), PASSWORD, "Live", "Session", null);
        String liveCookie = refreshCookie(live);
        UUID liveFamily = familyOf(liveCookie);

        ResponseEntity<Map> dead = register(
                restTemplate, randomPhone(), PASSWORD, "Dead", "Session", null);
        String deadCookie = refreshCookie(dead);
        String deadDescendant = refreshCookie(refresh(restTemplate, deadCookie));
        UUID deadFamily = familyOf(deadCookie);
        expireFamily(deadFamily);

        int deleted = cleanupService.cleanupExpired(Instant.now());

        assertThat(deleted).isGreaterThanOrEqualTo(2);
        assertThat(totalInFamily(deadFamily)).isZero();
        assertThat(activeInFamily(liveFamily)).as("live family preserved").isEqualTo(1);

        assertThat(cleanupService.cleanupExpired(Instant.now()))
                .as("idempotent second run").isZero();
        assertThat(refresh(restTemplate, liveCookie).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(deadDescendant).isNotBlank();
    }

    @Test
    void cleanupKeepsRevokedAncestorsOfLiveFamilies() {
        ResponseEntity<Map> session = register(
                restTemplate, randomPhone(), PASSWORD, "Ancestor", "Keep", null);
        String firstCookie = refreshCookie(session);
        String secondCookie = refreshCookie(refresh(restTemplate, firstCookie));
        UUID family = familyOf(secondCookie);

        // The family is still live: the revoked ancestor must survive so reuse
        // detection keeps working.
        assertThat(cleanupService.cleanupExpired(Instant.now())).isZero();
        assertThat(totalInFamily(family)).isEqualTo(2);
        assertThat(refresh(restTemplate, secondCookie).getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void cleanupConcurrentWithRefreshKeepsActiveSessionUsable() throws Exception {
        ResponseEntity<Map> live = register(
                restTemplate, randomPhone(), PASSWORD, "Concurrent", "Cleanup", null);
        String liveCookie = refreshCookie(live);
        UUID liveFamily = familyOf(liveCookie);

        ResponseEntity<Map> dead = register(
                restTemplate, randomPhone(), PASSWORD, "Concurrent", "Dead", null);
        UUID deadFamily = familyOf(refreshCookie(dead));
        expireFamily(deadFamily);

        CyclicBarrier barrier = new CyclicBarrier(2);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> cleanup = pool.submit(() -> {
                barrier.await(10, TimeUnit.SECONDS);
                return cleanupService.cleanupExpired(Instant.now());
            });
            Future<ResponseEntity<Map>> refresh = pool.submit(() -> {
                barrier.await(10, TimeUnit.SECONDS);
                return refresh(restTemplate, liveCookie);
            });

            assertThat(cleanup.get(30, TimeUnit.SECONDS)).isGreaterThanOrEqualTo(1);
            assertThat(refresh.get(30, TimeUnit.SECONDS).getStatusCode())
                    .as("cleanup must not break a concurrent refresh")
                    .isEqualTo(HttpStatus.OK);
        } finally {
            pool.shutdownNow();
        }
        assertThat(totalInFamily(deadFamily)).isZero();
        assertThat(activeInFamily(liveFamily)).isEqualTo(1);
    }

    private void expireFamily(UUID familyId) {
        jdbcTemplate.update(
                "UPDATE refresh_tokens SET family_expires_at = ? WHERE family_id = ?",
                Timestamp.from(Instant.now().minus(RETENTION_GRACE).minusSeconds(3600)),
                familyId);
    }

    private UUID familyOf(String rawCookie) {
        return jdbcTemplate.queryForObject(
                "SELECT family_id FROM refresh_tokens WHERE token_hash = ?",
                UUID.class,
                RefreshTokenGenerator.hash(rawCookie));
    }

    private Timestamp familyExpiryOf(UUID familyId) {
        return jdbcTemplate.queryForObject(
                "SELECT family_expires_at FROM refresh_tokens WHERE family_id = ? LIMIT 1",
                Timestamp.class,
                familyId);
    }

    private int activeInFamily(UUID familyId) {
        return jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE family_id = ? AND revoked_at IS NULL",
                Integer.class,
                familyId);
    }

    private int totalInFamily(UUID familyId) {
        return jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE family_id = ?",
                Integer.class,
                familyId);
    }
}
