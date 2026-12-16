package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.error;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshCookie;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshRequestHeaders;
import static com.vetconnect.integration.IdentityApiTestSupport.registerBody;
import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.identity.application.RefreshTokenGenerator;
import com.vetconnect.shared.ratelimit.InMemoryRateLimiter;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;

/**
 * Phase C3 end-to-end proof that the application limiter also protects the
 * registration and refresh endpoints over real HTTP (login is covered by
 * {@link RateLimitIntegrationTest}). A trusted-proxy configuration gives each
 * test method an isolated bucket via a distinct right-most
 * {@code X-Forwarded-For} hop, so the shared fixed window cannot leak between
 * methods. The refresh case additionally proves that a {@code 429} rejection
 * happens before rotation and therefore does not consume the presented token.
 */
@TestPropertySource(properties = {
        "vetconnect.rate-limit.enabled=true",
        "vetconnect.rate-limit.trusted-proxy=true",
        "vetconnect.rate-limit.auth.requests=2",
        "vetconnect.rate-limit.auth.window=PT1M",
        "vetconnect.rate-limit.refresh.requests=2",
        "vetconnect.rate-limit.refresh.window=PT1M"
})
@Import(RateLimitRegistrationRefreshIntegrationTest.FixedRateLimitClock.class)
class RateLimitRegistrationRefreshIntegrationTest extends AbstractPostgresIntegrationTest {

    /**
     * Epoch-aligned fixed window with a frozen clock: the whole burst runs in the
     * same window, so the assertions no longer depend on where the real clock is
     * relative to a one-minute boundary. Production keeps the system clock.
     */
    @TestConfiguration
    static class FixedRateLimitClock {

        @Bean
        @Primary
        InMemoryRateLimiter fixedClockRateLimiter() {
            return new InMemoryRateLimiter(
                    Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC));
        }
    }

    private static final String PASSWORD = "Password123";

    @Autowired
    private ApiTestClient restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void registrationSharesAuthBucketWithLoginAndIsThrottled() {
        String forwardedFor = "198.51.100.11";
        String firstPhone = randomPhone();
        String blockedPhone = randomPhone();

        ResponseEntity<Map> registered = registerWithForwardedFor(firstPhone, forwardedFor);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(registered.getHeaders().getFirst("X-RateLimit-Limit")).isEqualTo("2");

        // A failed login consumes the same "auth" bucket as registration.
        ResponseEntity<Map> wrongPassword = loginWithForwardedFor(firstPhone, forwardedFor);
        assertThat(wrongPassword.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        ResponseEntity<Map> throttled = registerWithForwardedFor(blockedPhone, forwardedFor);
        assertThat(throttled.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(throttled.getHeaders().getFirst("Retry-After")).isNotBlank();
        assertThat(throttled.getHeaders().getFirst("X-RateLimit-Remaining")).isEqualTo("0");
        assertThat(error(throttled)).containsEntry("code", "RATE_LIMIT_EXCEEDED");

        Integer blockedUsers = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM users WHERE phone_number = ?",
                Integer.class,
                blockedPhone);
        assertThat(blockedUsers).isZero();
    }

    @Test
    void refreshIsThrottledAfterLegitimateRefreshesWithoutConsumingToken() {
        String registerForwardedFor = "198.51.100.22";
        String refreshForwardedFor = "198.51.100.23";

        ResponseEntity<Map> registered = registerWithForwardedFor(
                randomPhone(), registerForwardedFor);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String token1 = refreshCookie(registered);

        ResponseEntity<Map> firstRefresh = refreshWithForwardedFor(token1, refreshForwardedFor);
        assertThat(firstRefresh.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(firstRefresh.getHeaders().getFirst("X-RateLimit-Limit")).isEqualTo("2");

        ResponseEntity<Map> secondRefresh = refreshWithForwardedFor(
                refreshCookie(firstRefresh), refreshForwardedFor);
        assertThat(secondRefresh.getStatusCode()).isEqualTo(HttpStatus.OK);
        String token3 = refreshCookie(secondRefresh);

        ResponseEntity<Map> throttled = refreshWithForwardedFor(token3, refreshForwardedFor);
        assertThat(throttled.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(throttled.getHeaders().getFirst("Retry-After")).isNotBlank();
        assertThat(throttled.getHeaders().getFirst("X-RateLimit-Remaining")).isEqualTo("0");
        assertThat(error(throttled)).containsEntry("code", "RATE_LIMIT_EXCEEDED");

        // The 429 is produced by the filter before the controller, so the
        // presented token must not have been rotated or revoked: the client
        // can retry the same token once the window resets.
        Boolean token3Revoked = jdbcTemplate.queryForObject(
                "SELECT revoked_at IS NOT NULL FROM refresh_tokens WHERE token_hash = ?",
                Boolean.class,
                RefreshTokenGenerator.hash(token3));
        assertThat(token3Revoked).isFalse();
    }

    private ResponseEntity<Map> registerWithForwardedFor(String phone, String forwardedFor) {
        HttpHeaders headers = forwardedHeaders(forwardedFor);
        return restTemplate.exchange(
                "/api/v1/auth/register",
                HttpMethod.POST,
                new HttpEntity<>(
                        registerBody(phone, PASSWORD, "Rate", "Limited", null), headers),
                Map.class);
    }

    private ResponseEntity<Map> loginWithForwardedFor(String phone, String forwardedFor) {
        HttpHeaders headers = forwardedHeaders(forwardedFor);
        return restTemplate.exchange(
                "/api/v1/auth/login",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("phoneNumber", phone, "password", "WrongPassword1"), headers),
                Map.class);
    }

    private ResponseEntity<Map> refreshWithForwardedFor(String cookie, String forwardedFor) {
        HttpHeaders headers = refreshRequestHeaders(cookie);
        headers.set("X-Forwarded-For", forwardedFor);
        return restTemplate.exchange(
                "/api/v1/auth/refresh",
                HttpMethod.POST,
                new HttpEntity<>(headers),
                Map.class);
    }

    private static HttpHeaders forwardedHeaders(String forwardedFor) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setAccept(java.util.List.of(MediaType.APPLICATION_JSON));
        headers.set("X-Forwarded-For", forwardedFor);
        return headers;
    }
}
