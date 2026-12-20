package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.error;
import static org.assertj.core.api.Assertions.assertThat;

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
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.TestPropertySource;

/**
 * The public forgot-password endpoint shares the per-IP authentication policy,
 * so it cannot be used to enumerate addresses or to flood token generation.
 */
@TestPropertySource(properties = {
        "vetconnect.rate-limit.enabled=true",
        "vetconnect.rate-limit.trusted-proxy=false",
        "vetconnect.rate-limit.auth.requests=1",
        "vetconnect.rate-limit.auth.window=PT1M",
        "vetconnect.security.password-reset.delivery=none"
})
@Import(PasswordResetRateLimitIntegrationTest.FixedRateLimitClock.class)
class PasswordResetRateLimitIntegrationTest extends AbstractPostgresIntegrationTest {

    @TestConfiguration
    static class FixedRateLimitClock {

        @Bean
        @Primary
        InMemoryRateLimiter fixedClockRateLimiter() {
            return new InMemoryRateLimiter(
                    Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC));
        }
    }

    @Autowired
    private ApiTestClient restTemplate;

    @Test
    void forgotPasswordIsThrottledAfterTheConfiguredLimit() {
        ResponseEntity<Map> first = forgotPassword("r2-limit@example.com");
        ResponseEntity<Map> second = forgotPassword("r2-limit@example.com");

        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(second.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(second.getHeaders().getFirst("Retry-After")).isNotBlank();
        assertThat(error(second)).containsEntry("code", "RATE_LIMIT_EXCEEDED");
    }

    private ResponseEntity<Map> forgotPassword(String email) {
        return restTemplate.exchange(
                "/api/v1/auth/forgot-password",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("email", email), IdentityApiTestSupport.jsonHeaders()),
                Map.class);
    }
}
