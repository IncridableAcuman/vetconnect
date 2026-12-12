package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.error;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.refresh;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshCookie;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static com.vetconnect.integration.IdentityApiTestSupport.userId;
import static org.assertj.core.api.Assertions.assertThat;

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
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Real PostgreSQL concurrency proof for refresh-token rotation.
 *
 * <p>Two requests present the same refresh token at the same time. The row lock in
 * {@code RefreshTokenRepository.findByTokenHashForUpdate} must serialize them: exactly
 * one rotates, the other observes the committed revocation and is treated as reuse.
 * The family is then revoked, so no valid descendant survives.</p>
 */
class RefreshTokenConcurrencyIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void concurrentRefreshOfTheSameTokenYieldsOnlyOneRotation() throws Exception {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Concurrent", "Refresh", null);
        String firstCookie = refreshCookie(registered);
        UUID userId = userId(registered);

        assertThat(firstCookie).isNotBlank();

        CyclicBarrier barrier = new CyclicBarrier(2);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            List<Future<ResponseEntity<Map>>> futures = new ArrayList<>();
            for (int i = 0; i < 2; i++) {
                futures.add(pool.submit(() -> {
                    barrier.await(10, TimeUnit.SECONDS);
                    return refresh(restTemplate, firstCookie);
                }));
            }

            List<ResponseEntity<Map>> responses = new ArrayList<>();
            for (Future<ResponseEntity<Map>> future : futures) {
                responses.add(future.get(30, TimeUnit.SECONDS));
            }

            long successes = responses.stream()
                    .filter(r -> r.getStatusCode() == HttpStatus.OK)
                    .count();
            long rejections = responses.stream()
                    .filter(r -> r.getStatusCode() == HttpStatus.UNAUTHORIZED)
                    .count();

            assertThat(successes).as("exactly one rotation may succeed").isEqualTo(1);
            assertThat(rejections).as("the loser is rejected").isEqualTo(1);

            ResponseEntity<Map> rejected = responses.stream()
                    .filter(r -> r.getStatusCode() == HttpStatus.UNAUTHORIZED)
                    .findFirst()
                    .orElseThrow();
            assertThat(error(rejected)).containsEntry("code", "REFRESH_TOKEN_REUSE_DETECTED");

            // The reuse response revokes the whole family, so the winner's freshly
            // issued descendant must not remain valid either.
            Integer activeInFamily = jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM refresh_tokens WHERE user_id = ? AND revoked_at IS NULL",
                    Integer.class,
                    userId);
            assertThat(activeInFamily).as("no valid descendant survives").isZero();

            String winnerCookie = responses.stream()
                    .filter(r -> r.getStatusCode() == HttpStatus.OK)
                    .map(r -> refreshCookie(r))
                    .findFirst()
                    .orElseThrow();
            ResponseEntity<Map> replayOfWinner = refresh(restTemplate, winnerCookie);
            assertThat(replayOfWinner.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
            assertThat(error(replayOfWinner))
                    .containsEntry("code", "REFRESH_TOKEN_REUSE_DETECTED");
        } finally {
            pool.shutdownNow();
        }
    }
}
