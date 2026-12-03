package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.shared.config.CorrelationIdContext;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

class ApplicationContextIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private TestRestTemplate restTemplate;

    @Test
    void healthEndpointReturnsEnvelopeAndPropagatesCorrelationId() {
        HttpHeaders headers = new HttpHeaders();
        headers.set(CorrelationIdContext.HEADER_NAME, "test-cid-123");

        ResponseEntity<Map> response = restTemplate.exchange(
                "/api/v1/health",
                HttpMethod.GET,
                new HttpEntity<>(headers),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getHeaders().getFirst(CorrelationIdContext.HEADER_NAME)).isEqualTo("test-cid-123");
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("success")).isEqualTo(true);
        assertThat(response.getBody().get("correlationId")).isEqualTo("test-cid-123");
        assertThat(response.getBody().get("timestamp")).isNotNull();
    }

    @Test
    void actuatorHealthIsPubliclyReachableAndProtectedEndpointsRequireAuth() {
        ResponseEntity<Map> actuatorHealth = restTemplate.getForEntity("/actuator/health", Map.class);
        assertThat(actuatorHealth.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(actuatorHealth.getBody()).containsEntry("status", "UP");

        ResponseEntity<String> protectedResponse = restTemplate.getForEntity("/api/v1/users/me", String.class);
        assertThat(protectedResponse.getStatusCode()).isIn(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN);
    }
}
