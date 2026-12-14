package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.csrfOnlyHeaders;
import static com.vetconnect.integration.IdentityApiTestSupport.error;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.refresh;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshCookie;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshRequestHeaders;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static com.vetconnect.integration.IdentityApiTestSupport.userId;
import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.identity.application.RefreshTokenGenerator;
import java.util.ArrayList;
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
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Phase C5.3.1: logout must revoke the whole refresh-token family, keep other
 * sessions of the same user and other users intact, stay idempotent, and never
 * produce a 5xx when racing refresh or another logout.
 */
class C53LogoutFamilyRevocationIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void logoutRevokesWholeFamilyButLeavesOtherSessionsActive() {
        String phone = randomPhone();
        ResponseEntity<Map> sessionA = register(restTemplate, phone, PASSWORD, "Logout", "Family", null);
        ResponseEntity<Map> sessionB = login(restTemplate, phone, PASSWORD);

        String a1 = refreshCookie(sessionA);
        String b1 = refreshCookie(sessionB);
        UUID familyA = familyOf(a1);
        UUID familyB = familyOf(b1);
        assertThat(familyA).isNotEqualTo(familyB);

        // Build a multi-token family: a1 -> a2.
        String a2 = refreshCookie(refresh(restTemplate, a1));
        assertThat(activeInFamily(familyA)).isEqualTo(1);
        assertThat(totalInFamily(familyA)).isEqualTo(2);

        ResponseEntity<Map> logout = logout(a2);
        assertThat(logout.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(activeInFamily(familyA)).as("whole family revoked").isZero();
        assertThat(activeInFamily(familyB)).as("independent family untouched").isEqualTo(1);

        // Replaying any consumed token of the dead family stays rejected.
        ResponseEntity<Map> replay = refresh(restTemplate, a1);
        assertThat(replay.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        // The other session still rotates normally.
        ResponseEntity<Map> refreshB = refresh(restTemplate, b1);
        assertThat(refreshB.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(refreshCookie(refreshB)).isNotBlank().isNotEqualTo(b1);
    }

    @Test
    void repeatedLogoutIsIdempotent() {
        ResponseEntity<Map> session = register(
                restTemplate, randomPhone(), PASSWORD, "Repeat", "Logout", null);
        String cookie = refreshCookie(session);
        UUID family = familyOf(cookie);

        assertThat(logout(cookie).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(logout(cookie).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(logout("unknown-forged-token").getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(activeInFamily(family)).isZero();
    }

    @Test
    void logoutWithoutCookieIsNoop() {
        ResponseEntity<Map> response = restTemplate.exchange(
                "/api/v1/auth/logout",
                HttpMethod.POST,
                new HttpEntity<>(csrfOnlyHeaders()),
                Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
    }

    @Test
    void logoutDoesNotAffectAnotherUser() {
        ResponseEntity<Map> victim = register(
                restTemplate, randomPhone(), PASSWORD, "Victim", "User", null);
        ResponseEntity<Map> bystander = register(
                restTemplate, randomPhone(), PASSWORD, "Bystander", "User", null);

        String victimCookie = refreshCookie(victim);
        String bystanderCookie = refreshCookie(bystander);
        UUID victimFamily = familyOf(victimCookie);
        UUID bystanderFamily = familyOf(bystanderCookie);
        UUID bystanderUser = userId(bystander);

        assertThat(logout(victimCookie).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        assertThat(activeInFamily(victimFamily)).isZero();
        assertThat(activeInFamily(bystanderFamily)).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE user_id = ? AND revoked_at IS NULL",
                Integer.class,
                bystanderUser)).isEqualTo(1);
    }

    @Test
    void concurrentRefreshAndLogoutLeaveNoActiveDescendantAndNoServerError() throws Exception {
        ResponseEntity<Map> session = register(
                restTemplate, randomPhone(), PASSWORD, "Race", "RefreshLogout", null);
        String cookie = refreshCookie(session);
        UUID family = familyOf(cookie);

        CyclicBarrier barrier = new CyclicBarrier(2);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<ResponseEntity<Map>> refreshFuture = pool.submit(() -> {
                barrier.await(10, TimeUnit.SECONDS);
                return refresh(restTemplate, cookie);
            });
            Future<ResponseEntity<Map>> logoutFuture = pool.submit(() -> {
                barrier.await(10, TimeUnit.SECONDS);
                return logout(cookie);
            });

            List<ResponseEntity<Map>> responses = List.of(
                    refreshFuture.get(30, TimeUnit.SECONDS),
                    logoutFuture.get(30, TimeUnit.SECONDS));

            assertThat(responses.stream().filter(r -> r.getStatusCode().is5xxServerError()).count())
                    .as("no 5xx under refresh/logout race").isZero();
            assertThat(responses.get(1).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
            assertThat(activeInFamily(family))
                    .as("no descendant may survive logout").isZero();
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void concurrentDoubleLogoutIsIdempotentAndLeavesNoActiveToken() throws Exception {
        ResponseEntity<Map> session = register(
                restTemplate, randomPhone(), PASSWORD, "Double", "Logout", null);
        String cookie = refreshCookie(session);
        UUID family = familyOf(cookie);

        List<ResponseEntity<Map>> responses = runConcurrently(2, () -> logout(cookie));

        assertThat(responses).allSatisfy(response ->
                assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT));
        assertThat(activeInFamily(family)).isZero();
    }

    @Test
    void fiveWayConcurrentLogoutBurstProducesNoServerError() throws Exception {
        ResponseEntity<Map> session = register(
                restTemplate, randomPhone(), PASSWORD, "Burst", "Logout", null);
        String cookie = refreshCookie(session);
        UUID family = familyOf(cookie);

        List<ResponseEntity<Map>> responses = runConcurrently(5, () -> logout(cookie));

        assertThat(responses.stream().filter(r -> r.getStatusCode().is5xxServerError()).count())
                .isZero();
        assertThat(responses).allSatisfy(response ->
                assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT));
        assertThat(activeInFamily(family)).isZero();
    }

    private ResponseEntity<Map> logout(String cookie) {
        return restTemplate.exchange(
                "/api/v1/auth/logout",
                HttpMethod.POST,
                new HttpEntity<>(refreshRequestHeaders(cookie)),
                Map.class);
    }

    private List<ResponseEntity<Map>> runConcurrently(
            int concurrency,
            java.util.concurrent.Callable<ResponseEntity<Map>> action
    ) throws Exception {
        CyclicBarrier barrier = new CyclicBarrier(concurrency);
        ExecutorService pool = Executors.newFixedThreadPool(concurrency);
        try {
            List<Future<ResponseEntity<Map>>> futures = new ArrayList<>();
            for (int i = 0; i < concurrency; i++) {
                futures.add(pool.submit(() -> {
                    barrier.await(10, TimeUnit.SECONDS);
                    return action.call();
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

    private UUID familyOf(String rawCookie) {
        return jdbcTemplate.queryForObject(
                "SELECT family_id FROM refresh_tokens WHERE token_hash = ?",
                UUID.class,
                RefreshTokenGenerator.hash(rawCookie));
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
