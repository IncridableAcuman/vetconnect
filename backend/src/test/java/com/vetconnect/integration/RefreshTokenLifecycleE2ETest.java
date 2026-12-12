package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.csrfOnlyHeaders;
import static com.vetconnect.integration.IdentityApiTestSupport.error;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.refresh;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshCookie;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static com.vetconnect.integration.IdentityApiTestSupport.userId;
import static org.assertj.core.api.Assertions.assertThat;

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
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Phase C3 end-to-end verification of refresh token rotation, SHA-256 persistence,
 * expiration, reuse detection, family isolation, cookie headers, and PostgreSQL
 * concurrency under burst traffic.
 */
class RefreshTokenLifecycleE2ETest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";
    private static final Pattern MAX_AGE_PATTERN = Pattern.compile("Max-Age=(\\d+)");

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void rotationPersistsHashedChainSameFamilyAndExactCookieAttributes() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Rotate", "Chain", null);
        UUID ownerId = userId(registered);
        String rawToken1 = refreshCookie(registered);
        assertSetCookieAttributes(registered, false);

        String hash1 = RefreshTokenGenerator.hash(rawToken1);
        assertThat(hash1).hasSize(64).isNotEqualTo(rawToken1);

        Map<String, Object> row1 = findTokenRow(hash1);
        UUID id1 = (UUID) row1.get("id");
        UUID familyId = (UUID) row1.get("family_id");
        assertThat(row1.get("user_id")).isEqualTo(ownerId);
        assertThat(row1.get("revoked_at")).isNull();
        assertThat(row1.get("replaced_by_token_id")).isNull();

        // First rotation: T1 -> T2
        ResponseEntity<Map> refresh1 = refresh(restTemplate, rawToken1);
        assertThat(refresh1.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertSetCookieAttributes(refresh1, false);
        String rawToken2 = refreshCookie(refresh1);
        String accessToken2 = accessToken(refresh1);
        assertThat(rawToken2).isNotBlank().isNotEqualTo(rawToken1);
        assertThat(accessToken2).isNotBlank().isNotEqualTo(accessToken(registered));

        // New access token works immediately against protected endpoints.
        ResponseEntity<Map> me = restTemplate.exchange(
                "/api/v1/users/me",
                HttpMethod.GET,
                new HttpEntity<>(bearer(accessToken2)),
                Map.class);
        assertThat(me.getStatusCode()).isEqualTo(HttpStatus.OK);

        String hash2 = RefreshTokenGenerator.hash(rawToken2);
        Map<String, Object> row1After = findTokenRow(hash1);
        Map<String, Object> row2 = findTokenRow(hash2);
        UUID id2 = (UUID) row2.get("id");

        assertThat(row1After.get("revoked_at")).isNotNull();
        assertThat(row1After.get("replaced_by_token_id")).isEqualTo(id2);
        assertThat(row2.get("family_id")).isEqualTo(familyId);
        assertThat(row2.get("user_id")).isEqualTo(ownerId);
        assertThat(row2.get("revoked_at")).isNull();
        assertThat(row2.get("replaced_by_token_id")).isNull();

        // Second rotation: T2 -> T3 keeps the same family
        ResponseEntity<Map> refresh2 = refresh(restTemplate, rawToken2);
        assertThat(refresh2.getStatusCode()).isEqualTo(HttpStatus.OK);
        String rawToken3 = refreshCookie(refresh2);
        Map<String, Object> row3 = findTokenRow(RefreshTokenGenerator.hash(rawToken3));
        assertThat(row3.get("family_id")).isEqualTo(familyId);
        assertThat(row3.get("revoked_at")).isNull();

        // Raw token never stored anywhere in refresh_tokens
        Integer rawMatches = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE token_hash IN (?, ?, ?)",
                Integer.class,
                rawToken1, rawToken2, rawToken3);
        assertThat(rawMatches).isZero();
    }

    @Test
    void reuseDetectionRevokesEntireFamilyWithoutAffectingOtherSessions() {
        String phone = randomPhone();
        ResponseEntity<Map> sessionA = register(
                restTemplate, phone, PASSWORD, "Family", "Isolation", null);
        ResponseEntity<Map> sessionB = login(restTemplate, phone, PASSWORD);

        String a1 = refreshCookie(sessionA);
        String b1 = refreshCookie(sessionB);

        UUID familyA = (UUID) findTokenRow(RefreshTokenGenerator.hash(a1)).get("family_id");
        UUID familyB = (UUID) findTokenRow(RefreshTokenGenerator.hash(b1)).get("family_id");
        assertThat(familyB).isNotEqualTo(familyA);

        // Rotate Family A twice: a1 -> a2 -> a3
        String a2 = refreshCookie(refresh(restTemplate, a1));
        String a3 = refreshCookie(refresh(restTemplate, a2));

        // Replay consumed token a1
        ResponseEntity<Map> replay = refresh(restTemplate, a1);
        assertThat(replay.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(error(replay)).containsEntry("code", "REFRESH_TOKEN_REUSE_DETECTED");

        // All 3 tokens in Family A must now be revoked in PostgreSQL
        Integer activeInFamilyA = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE family_id = ? AND revoked_at IS NULL",
                Integer.class,
                familyA);
        Integer totalInFamilyA = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE family_id = ?",
                Integer.class,
                familyA);
        assertThat(totalInFamilyA).isEqualTo(3);
        assertThat(activeInFamilyA).isZero();

        // Latest descendant a3 is rejected
        ResponseEntity<Map> descendantAttempt = refresh(restTemplate, a3);
        assertThat(descendantAttempt.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(error(descendantAttempt)).containsEntry("code", "REFRESH_TOKEN_REUSE_DETECTED");

        // Independent session Family B must remain active and usable
        Integer activeInFamilyB = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE family_id = ? AND revoked_at IS NULL",
                Integer.class,
                familyB);
        assertThat(activeInFamilyB).isEqualTo(1);

        ResponseEntity<Map> refreshB = refresh(restTemplate, b1);
        assertThat(refreshB.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(refreshCookie(refreshB)).isNotBlank().isNotEqualTo(b1);
    }

    @Test
    void expiredUnknownAndMissingRefreshTokensAreRejected() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Expired", "Token", null);
        String rawToken = refreshCookie(registered);
        String tokenHash = RefreshTokenGenerator.hash(rawToken);

        // Deterministically expire the token in PostgreSQL without sleeping.
        jdbcTemplate.update(
                "UPDATE refresh_tokens SET expires_at = ? WHERE token_hash = ?",
                Timestamp.from(Instant.now().minusSeconds(30)),
                tokenHash);

        ResponseEntity<Map> expiredResponse = refresh(restTemplate, rawToken);
        assertThat(expiredResponse.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(error(expiredResponse)).containsEntry("code", "INVALID_REFRESH_TOKEN");

        Map<String, Object> expiredRow = findTokenRow(tokenHash);
        assertThat(expiredRow.get("revoked_at")).isNotNull();

        // Unknown token
        ResponseEntity<Map> unknownResponse = refresh(restTemplate, "unknown-forged-refresh-token");
        assertThat(unknownResponse.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(error(unknownResponse)).containsEntry("code", "INVALID_REFRESH_TOKEN");

        // Missing cookie completely (valid CSRF headers, no Cookie header)
        ResponseEntity<Map> missingCookieResponse = restTemplate.exchange(
                "/api/v1/auth/refresh",
                HttpMethod.POST,
                new HttpEntity<>(csrfOnlyHeaders()),
                Map.class);
        assertThat(missingCookieResponse.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(error(missingCookieResponse)).containsEntry("code", "INVALID_REFRESH_TOKEN");
    }

    @Test
    void fiveWayConcurrentRefreshBurstProducesAtMostOneRotationAndPreservesOtherFamily()
            throws Exception {
        String phone = randomPhone();
        ResponseEntity<Map> targetSession = register(
                restTemplate, phone, PASSWORD, "Burst", "Concurrent", null);
        ResponseEntity<Map> separateSession = login(restTemplate, phone, PASSWORD);

        String contestedCookie = refreshCookie(targetSession);
        String contestedHash = RefreshTokenGenerator.hash(contestedCookie);
        UUID contestedFamilyId = (UUID) findTokenRow(contestedHash).get("family_id");

        String separateCookie = refreshCookie(separateSession);
        UUID separateFamilyId = (UUID) findTokenRow(
                RefreshTokenGenerator.hash(separateCookie)).get("family_id");

        int concurrency = 5;
        CyclicBarrier barrier = new CyclicBarrier(concurrency);
        ExecutorService pool = Executors.newFixedThreadPool(concurrency);
        try {
            List<Future<ResponseEntity<Map>>> futures = new ArrayList<>();
            for (int i = 0; i < concurrency; i++) {
                futures.add(pool.submit(() -> {
                    barrier.await(10, TimeUnit.SECONDS);
                    return refresh(restTemplate, contestedCookie);
                }));
            }

            List<ResponseEntity<Map>> responses = new ArrayList<>();
            for (Future<ResponseEntity<Map>> future : futures) {
                responses.add(future.get(30, TimeUnit.SECONDS));
            }

            long okCount = responses.stream()
                    .filter(r -> r.getStatusCode() == HttpStatus.OK)
                    .count();
            long reuseCount = responses.stream()
                    .filter(r -> r.getStatusCode() == HttpStatus.UNAUTHORIZED
                            && "REFRESH_TOKEN_REUSE_DETECTED".equals(error(r).get("code")))
                    .count();
            long serverErrors = responses.stream()
                    .filter(r -> r.getStatusCode().is5xxServerError())
                    .count();

            assertThat(serverErrors).isZero();
            assertThat(okCount).isEqualTo(1);
            assertThat(reuseCount).isEqualTo(concurrency - 1);

            Integer totalRowsInFamily = jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM refresh_tokens WHERE family_id = ?",
                    Integer.class,
                    contestedFamilyId);
            Integer activeRowsInFamily = jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM refresh_tokens WHERE family_id = ? AND revoked_at IS NULL",
                    Integer.class,
                    contestedFamilyId);
            assertThat(totalRowsInFamily).isEqualTo(2);
            assertThat(activeRowsInFamily).isZero();

            // Unrelated session family stays intact
            Integer activeInSeparate = jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM refresh_tokens WHERE family_id = ? AND revoked_at IS NULL",
                    Integer.class,
                    separateFamilyId);
            assertThat(activeInSeparate).isEqualTo(1);
            assertThat(refresh(restTemplate, separateCookie).getStatusCode()).isEqualTo(HttpStatus.OK);
        } finally {
            pool.shutdownNow();
        }
    }

    private Map<String, Object> findTokenRow(String tokenHash) {
        return jdbcTemplate.queryForMap(
                """
                SELECT id, user_id, token_hash, family_id, expires_at, revoked_at, replaced_by_token_id
                FROM refresh_tokens
                WHERE token_hash = ?
                """,
                tokenHash);
    }

    static void assertSetCookieAttributes(ResponseEntity<?> response, boolean expectSecure) {
        List<String> cookies = response.getHeaders().get(HttpHeaders.SET_COOKIE);
        assertThat(cookies).isNotEmpty();
        String setCookie = cookies.get(0);
        assertThat(setCookie)
                .contains("vetconnect_refresh=")
                .contains("Path=/api/v1/auth")
                .contains("HttpOnly")
                .contains("SameSite=Lax")
                .contains("Expires=");

        Matcher matcher = MAX_AGE_PATTERN.matcher(setCookie);
        assertThat(matcher.find()).as("Max-Age attribute present in: %s", setCookie).isTrue();
        long maxAge = Long.parseLong(matcher.group(1));
        // Configured TTL is 7 days (604800 seconds).
        assertThat(maxAge).isBetween(604_750L, 604_800L);

        if (expectSecure) {
            assertThat(setCookie).contains("; Secure");
        } else {
            assertThat(setCookie).doesNotContain("; Secure");
        }
    }
}
