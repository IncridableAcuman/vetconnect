package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.ALLOWED_ORIGIN;
import static com.vetconnect.integration.IdentityApiTestSupport.REFRESH_COOKIE_NAME;
import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshCookie;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.identity.application.RefreshTokenGenerator;
import com.vetconnect.shared.security.SecurityHeaders;
import java.net.URI;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Phase C3 real-HTTP CSRF verification through Tomcat, CORS, Spring Security
 * firewall, and CookieAuthCsrfFilter.
 */
class CsrfE2ETest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void refreshEnforcesCsrfHeaderAndOriginOrRefererOverRealHttp() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Csrf", "Refresh", null);
        String cookie = refreshCookie(registered);
        String tokenHash = RefreshTokenGenerator.hash(cookie);

        // 1. Missing CSRF header
        HttpHeaders missingCsrf = cookieHeaders(cookie);
        missingCsrf.set(HttpHeaders.ORIGIN, ALLOWED_ORIGIN);
        ResponseEntity<String> noHeaderResp = postRaw("/api/v1/auth/refresh", missingCsrf);
        assertThat(noHeaderResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(noHeaderResp.getBody()).contains("CSRF_VALIDATION_FAILED");

        // 2. Invalid CSRF header value
        HttpHeaders invalidCsrf = cookieHeaders(cookie);
        invalidCsrf.set(SecurityHeaders.CSRF_PROTECTION_HEADER, "0");
        invalidCsrf.set(HttpHeaders.ORIGIN, ALLOWED_ORIGIN);
        ResponseEntity<String> invalidHeaderResp = postRaw("/api/v1/auth/refresh", invalidCsrf);
        assertThat(invalidHeaderResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(invalidHeaderResp.getBody()).contains("CSRF_VALIDATION_FAILED");

        // 3. Valid CSRF header, missing Origin and Referer
        HttpHeaders missingOrigin = cookieHeaders(cookie);
        missingOrigin.set(SecurityHeaders.CSRF_PROTECTION_HEADER, SecurityHeaders.CSRF_PROTECTION_VALUE);
        ResponseEntity<String> missingOriginResp = postRaw("/api/v1/auth/refresh", missingOrigin);
        assertThat(missingOriginResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(missingOriginResp.getBody()).contains("CSRF_VALIDATION_FAILED");

        // 4. Valid CSRF header, foreign Origin
        HttpHeaders foreignOrigin = cookieHeaders(cookie);
        foreignOrigin.set(SecurityHeaders.CSRF_PROTECTION_HEADER, SecurityHeaders.CSRF_PROTECTION_VALUE);
        foreignOrigin.set(HttpHeaders.ORIGIN, "https://evil.example");
        ResponseEntity<String> foreignOriginResp = postRaw("/api/v1/auth/refresh", foreignOrigin);
        assertThat(foreignOriginResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // 5. Valid CSRF header, foreign Referer (without Origin)
        HttpHeaders foreignReferer = cookieHeaders(cookie);
        foreignReferer.set(SecurityHeaders.CSRF_PROTECTION_HEADER, SecurityHeaders.CSRF_PROTECTION_VALUE);
        foreignReferer.set(HttpHeaders.REFERER, "https://evil.example/attack");
        ResponseEntity<String> foreignRefererResp = postRaw("/api/v1/auth/refresh", foreignReferer);
        assertThat(foreignRefererResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(foreignRefererResp.getBody()).contains("CSRF_VALIDATION_FAILED");

        // Token must still be unrevoked in DB after all rejected attempts.
        assertThat(isRevoked(tokenHash)).isFalse();

        // 6. Allowed Referer fallback (without Origin) + valid CSRF header succeeds
        HttpHeaders allowedReferer = cookieHeaders(cookie);
        allowedReferer.set(SecurityHeaders.CSRF_PROTECTION_HEADER, SecurityHeaders.CSRF_PROTECTION_VALUE);
        allowedReferer.set(HttpHeaders.REFERER, ALLOWED_ORIGIN + "/profile");
        ResponseEntity<String> refererSuccess = postRaw("/api/v1/auth/refresh", allowedReferer);
        assertThat(refererSuccess.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(isRevoked(tokenHash)).isTrue();
    }

    @Test
    void logoutEnforcesCsrfProtectionAndDoesNotRevokeTokenOnFailure() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Csrf", "Logout", null);
        String cookie = refreshCookie(registered);
        String tokenHash = RefreshTokenGenerator.hash(cookie);

        // Missing CSRF header
        HttpHeaders missingCsrf = cookieHeaders(cookie);
        missingCsrf.set(HttpHeaders.ORIGIN, ALLOWED_ORIGIN);
        ResponseEntity<String> missingHeaderResp = postRaw("/api/v1/auth/logout", missingCsrf);
        assertThat(missingHeaderResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(missingHeaderResp.getBody()).contains("CSRF_VALIDATION_FAILED");
        assertThat(isRevoked(tokenHash)).isFalse();

        // Invalid CSRF header
        HttpHeaders invalidCsrf = cookieHeaders(cookie);
        invalidCsrf.set(SecurityHeaders.CSRF_PROTECTION_HEADER, "invalid");
        invalidCsrf.set(HttpHeaders.ORIGIN, ALLOWED_ORIGIN);
        ResponseEntity<String> invalidHeaderResp = postRaw("/api/v1/auth/logout", invalidCsrf);
        assertThat(invalidHeaderResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(isRevoked(tokenHash)).isFalse();

        // Foreign Origin
        HttpHeaders foreignOrigin = cookieHeaders(cookie);
        foreignOrigin.set(SecurityHeaders.CSRF_PROTECTION_HEADER, SecurityHeaders.CSRF_PROTECTION_VALUE);
        foreignOrigin.set(HttpHeaders.ORIGIN, "https://attacker.example");
        ResponseEntity<String> foreignOriginResp = postRaw("/api/v1/auth/logout", foreignOrigin);
        assertThat(foreignOriginResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(isRevoked(tokenHash)).isFalse();

        // Valid CSRF header + allowed Origin succeeds and revokes token
        HttpHeaders valid = cookieHeaders(cookie);
        valid.set(SecurityHeaders.CSRF_PROTECTION_HEADER, SecurityHeaders.CSRF_PROTECTION_VALUE);
        valid.set(HttpHeaders.ORIGIN, ALLOWED_ORIGIN);
        ResponseEntity<String> logoutSuccess = postRaw("/api/v1/auth/logout", valid);
        assertThat(logoutSuccess.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(isRevoked(tokenHash)).isTrue();
    }

    @Test
    void pathParameterAndEncodedPathVariantsCannotBypassCsrfProtectionOverRealHttp() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Path", "Bypass", null);
        String cookie = refreshCookie(registered);
        String tokenHash = RefreshTokenGenerator.hash(cookie);

        HttpHeaders noCsrf = cookieHeaders(cookie);
        noCsrf.set(HttpHeaders.ORIGIN, ALLOWED_ORIGIN);

        List<String> bypassCandidates = List.of(
                "/api/v1/auth/refresh;x=1",
                "/api/v1/auth/refresh/",
                "/api/v1/auth/%72efresh",
                "/api/v1/auth/logout;x=1",
                "/api/v1/auth/logout/",
                "/api/v1/auth/%6cogout"
        );

        for (String candidatePath : bypassCandidates) {
            ResponseEntity<String> response = postRaw(candidatePath, noCsrf);
            assertThat(response.getStatusCode().is4xxClientError())
                    .as("Expected 4xx rejection for %s, got %s", candidatePath, response.getStatusCode())
                    .isTrue();
            assertThat(isRevoked(tokenHash))
                    .as("Token must remain unrevoked after %s", candidatePath)
                    .isFalse();
        }
    }

    @Test
    void safeMethodsAndIntentionalNonCookieAuthEndpointsRemainAccessibleWithoutCsrfHeader() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Safe", "Methods", null);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(login(restTemplate, phone, PASSWORD).getStatusCode()).isEqualTo(HttpStatus.OK);

        // Safe GET endpoints (public and bearer-protected) do not require CSRF headers.
        ResponseEntity<Map> health = restTemplate.getForEntity("/api/v1/health", Map.class);
        assertThat(health.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<Map> me = restTemplate.exchange(
                "/api/v1/users/me",
                HttpMethod.GET,
                new HttpEntity<>(bearer(accessToken(registered))),
                Map.class);
        assertThat(me.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private ResponseEntity<String> postRaw(String rawPath, HttpHeaders headers) {
        URI uri = URI.create("http://localhost:" + port + rawPath);
        return restTemplate.exchange(uri, HttpMethod.POST, new HttpEntity<>(headers), String.class);
    }

    private static HttpHeaders cookieHeaders(String refreshCookieValue) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set(HttpHeaders.COOKIE, REFRESH_COOKIE_NAME + "=" + refreshCookieValue);
        return headers;
    }

    private boolean isRevoked(String tokenHash) {
        return Boolean.TRUE.equals(jdbcTemplate.queryForObject(
                "SELECT revoked_at IS NOT NULL FROM refresh_tokens WHERE token_hash = ?",
                Boolean.class,
                tokenHash));
    }
}
