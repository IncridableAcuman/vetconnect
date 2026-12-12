package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.error;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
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
class RateLimitIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private TestRestTemplate restTemplate;

    @Test
    void loginIsThrottledAfterConfiguredLimit() {
        String phone = randomPhone();

        ResponseEntity<Map> first = login(restTemplate, phone, "WrongPassword1");
        ResponseEntity<Map> second = login(restTemplate, phone, "WrongPassword1");
        ResponseEntity<Map> third = login(restTemplate, phone, "WrongPassword1");

        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(second.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        assertThat(third.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(third.getHeaders().getFirst("Retry-After")).isNotBlank();
        assertThat(error(third)).containsEntry("code", "RATE_LIMIT_EXCEEDED");
    }
}
