package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.ALLOWED_ORIGIN;
import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.shared.config.CorrelationIdContext;
import com.vetconnect.shared.security.SecurityHeaders;
import java.util.Locale;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

/**
 * Phase C5.6.3 real-HTTP CORS verification through the Spring Security CORS
 * filter: exact-origin allowlisting, credentialed requests, preflight handling
 * and the header allowlist. A foreign origin must never receive CORS headers and
 * must never reach a controller.
 */
class CorsSecurityE2ETest extends AbstractPostgresIntegrationTest {

    private static final String UNKNOWN_ORIGIN = "https://evil.example";
    private static final String PASSWORD = "Password123";

    @Autowired
    private ApiTestClient restTemplate;

    @Test
    void preflightFromAllowedOriginIsAcceptedWithCredentialsAndAllowlistedHeaders() {
        HttpHeaders headers = preflightHeaders(ALLOWED_ORIGIN, "POST",
                "authorization,content-type,x-csrf-protection,x-correlation-id");

        ResponseEntity<String> response = preflight("/api/v1/auth/login", headers);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getHeaders().getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN))
                .isEqualTo(ALLOWED_ORIGIN);
        assertThat(response.getHeaders().getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS))
                .isEqualTo("true");

        String allowedMethods = lower(
                response.getHeaders().getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS));
        assertThat(allowedMethods).contains("post", "get", "put", "patch", "delete", "options");

        String allowedHeaders = lower(
                response.getHeaders().getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS));
        assertThat(allowedHeaders).contains(
                "authorization",
                "content-type",
                lower(SecurityHeaders.CSRF_PROTECTION_HEADER),
                lower(CorrelationIdContext.HEADER_NAME));

        assertThat(lower(response.getHeaders().getFirst(HttpHeaders.VARY)))
                .contains("origin");
    }

    @Test
    void preflightFromUnknownOriginIsRejectedWithoutCorsHeaders() {
        HttpHeaders headers = preflightHeaders(UNKNOWN_ORIGIN, "POST", "content-type");

        ResponseEntity<String> response = preflight("/api/v1/auth/login", headers);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(response.getHeaders().getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN)).isNull();
        assertThat(response.getHeaders().getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS)).isNull();
    }

    @Test
    void preflightRequestingANonAllowlistedHeaderIsRejected() {
        HttpHeaders headers = preflightHeaders(ALLOWED_ORIGIN, "POST", "x-evil-header");

        ResponseEntity<String> response = preflight("/api/v1/auth/login", headers);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(response.getHeaders().getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN)).isNull();
    }

    @Test
    void preflightIsPermittedWithoutAuthentication() {
        // /api/v1/users/me requires authentication, but a preflight must still be
        // answered by the CORS filter before authorization runs.
        HttpHeaders headers = preflightHeaders(ALLOWED_ORIGIN, "GET", "authorization");

        ResponseEntity<String> response = preflight("/api/v1/users/me", headers);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getHeaders().getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN))
                .isEqualTo(ALLOWED_ORIGIN);
    }

    @Test
    void actualRequestFromAllowedOriginGetsCorsHeadersAndExposesCorrelationId() {
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.ORIGIN, ALLOWED_ORIGIN);

        ResponseEntity<Map> response = restTemplate.exchange(
                "/api/v1/health", HttpMethod.GET, new HttpEntity<>(headers), Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getHeaders().getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN))
                .isEqualTo(ALLOWED_ORIGIN);
        assertThat(response.getHeaders().getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS))
                .isEqualTo("true");
        assertThat(lower(response.getHeaders().getFirst(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS)))
                .contains(lower(CorrelationIdContext.HEADER_NAME));
    }

    @Test
    void actualRequestFromUnknownOriginIsRejectedBeforeTheController() {
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.ORIGIN, UNKNOWN_ORIGIN);

        ResponseEntity<String> response = restTemplate.exchange(
                "/api/v1/health", HttpMethod.GET, new HttpEntity<>(headers), String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(response.getHeaders().getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN)).isNull();
    }

    @Test
    void credentialedCookieRequestIsAcceptedFromAllowedOriginAndRejectedFromUnknownOrigin() {
        String phone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, "Cors", "Cookie", null);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String cookie = IdentityApiTestSupport.refreshCookie(registered);

        // Allowed origin: the credentialed refresh succeeds and echoes CORS headers.
        ResponseEntity<Map> allowed = restTemplate.exchange(
                "/api/v1/auth/refresh",
                HttpMethod.POST,
                new HttpEntity<>(cookieHeaders(cookie, ALLOWED_ORIGIN)),
                Map.class);
        assertThat(allowed.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(allowed.getHeaders().getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN))
                .isEqualTo(ALLOWED_ORIGIN);
        String rotatedCookie = IdentityApiTestSupport.refreshCookie(allowed);

        // Unknown origin: rejected, and the rotated token stays usable afterwards.
        ResponseEntity<String> rejected = restTemplate.exchange(
                "/api/v1/auth/refresh",
                HttpMethod.POST,
                new HttpEntity<>(cookieHeaders(rotatedCookie, UNKNOWN_ORIGIN)),
                String.class);
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(rejected.getHeaders().getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN)).isNull();

        ResponseEntity<Map> retried = restTemplate.exchange(
                "/api/v1/auth/refresh",
                HttpMethod.POST,
                new HttpEntity<>(cookieHeaders(rotatedCookie, ALLOWED_ORIGIN)),
                Map.class);
        assertThat(retried.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private ResponseEntity<String> preflight(String path, HttpHeaders headers) {
        return restTemplate.exchange(path, HttpMethod.OPTIONS, new HttpEntity<>(headers), String.class);
    }

    private static HttpHeaders preflightHeaders(String origin, String method, String requestHeaders) {
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.ORIGIN, origin);
        headers.set(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, method);
        headers.set(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, requestHeaders);
        return headers;
    }

    private static HttpHeaders cookieHeaders(String cookie, String origin) {
        HttpHeaders headers = IdentityApiTestSupport.jsonHeaders();
        headers.set(HttpHeaders.COOKIE, IdentityApiTestSupport.REFRESH_COOKIE_NAME + "=" + cookie);
        headers.set(SecurityHeaders.CSRF_PROTECTION_HEADER, SecurityHeaders.CSRF_PROTECTION_VALUE);
        headers.set(HttpHeaders.ORIGIN, origin);
        return headers;
    }

    private static String lower(String value) {
        return value == null ? "" : value.toLowerCase(Locale.ROOT);
    }
}
