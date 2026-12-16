package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.error;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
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
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.TestPropertySource;

/**
 * End-to-end proof that the application-level limiter protects the real login
 * endpoint (not just the filter in isolation).
 */
@TestPropertySource(properties = {
        "vetconnect.rate-limit.enabled=true",
        "vetconnect.rate-limit.trusted-proxy=false",
        "vetconnect.rate-limit.auth.requests=2",
        "vetconnect.rate-limit.auth.window=PT1M"
})
@Import(RateLimitIntegrationTest.FixedRateLimitClock.class)
class RateLimitIntegrationTest extends AbstractPostgresIntegrationTest {

    /** Frozen, epoch-aligned clock: the three login calls always share one window. */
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
    void loginIsThrottledAfterConfiguredLimit() {
        String phone = randomPhone();

        ResponseEntity<Map> first = login(restTemplate, phone, "WrongPassword1");
        ResponseEntity<Map> second = login(restTemplate, phone, "WrongPassword1");
        ResponseEntity<Map> third = login(restTemplate, phone, "WrongPassword1");

        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        // One request consumes exactly one token: the limiter must not run twice
        // per request (the filter is also a servlet-registered bean).
        assertThat(first.getHeaders().getFirst("X-RateLimit-Remaining")).isEqualTo("1");
        assertThat(second.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(second.getHeaders().getFirst("X-RateLimit-Remaining")).isEqualTo("0");

        assertThat(third.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(third.getHeaders().getFirst("Retry-After")).isNotBlank();
        assertThat(error(third)).containsEntry("code", "RATE_LIMIT_EXCEEDED");
    }
}
