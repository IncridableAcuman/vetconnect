package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.REFRESH_COOKIE_NAME;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshCookie;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.shared.security.SecurityHeaders;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * Phase C3 end-to-end verification under the {@code prod} Spring profile:
 * verifies {@code ProductionConfigurationGuard}, {@code Secure} refresh cookies
 * across register/login/refresh/logout, and strict production CORS enforcement.
 *
 * <p>Note: Tests inspect HTTP {@code Set-Cookie} headers emitted by Spring Boot
 * over local test HTTP; actual TLS termination is performed by Nginx in production.</p>
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureRestTestClient
@Import(ApiTestClientConfig.class)
@ActiveProfiles("prod")
class ProdProfileCookieSecurityE2ETest {

    private static final String PROD_ORIGIN = "https://app.vetconnect.uz";
    private static final String PASSWORD = "Password123";

    @DynamicPropertySource
    static void prodProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", AbstractPostgresIntegrationTest.POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", AbstractPostgresIntegrationTest.POSTGRES::getUsername);
        registry.add("spring.datasource.password", AbstractPostgresIntegrationTest.POSTGRES::getPassword);
        registry.add("vetconnect.cors.allowed-origins", () -> PROD_ORIGIN);
        registry.add("vetconnect.security.jwt.secret",
                () -> "prod-e2e-jwt-signing-secret-with-at-least-32-bytes");
        registry.add("vetconnect.rate-limit.enabled", () -> "false");
    }

    @Autowired
    private ApiTestClient restTemplate;

    @Test
    void prodProfileEmitsSecureHttpOnlySameSiteLaxCookiesAndEnforcesProdCorsOrigin() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Prod", "Cookie", null);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        RefreshTokenLifecycleE2ETest.assertSetCookieAttributes(registered, true);

        ResponseEntity<Map> loggedIn = IdentityApiTestSupport.login(restTemplate, phone, PASSWORD);
        assertThat(loggedIn.getStatusCode()).isEqualTo(HttpStatus.OK);
        RefreshTokenLifecycleE2ETest.assertSetCookieAttributes(loggedIn, true);
        String cookie = refreshCookie(loggedIn);

        // Localhost dev origin must be rejected under prod profile.
        HttpHeaders devOriginHeaders = prodRefreshHeaders(cookie, "http://localhost:5173");
        ResponseEntity<String> rejectedOrigin = restTemplate.exchange(
                "/api/v1/auth/refresh",
                HttpMethod.POST,
                new HttpEntity<>(devOriginHeaders),
                String.class);
        assertThat(rejectedOrigin.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Configured production origin succeeds and rotates with Secure flag.
        HttpHeaders prodHeaders = prodRefreshHeaders(cookie, PROD_ORIGIN);
        ResponseEntity<Map> refreshed = restTemplate.exchange(
                "/api/v1/auth/refresh",
                HttpMethod.POST,
                new HttpEntity<>(prodHeaders),
                Map.class);
        assertThat(refreshed.getStatusCode()).isEqualTo(HttpStatus.OK);
        RefreshTokenLifecycleE2ETest.assertSetCookieAttributes(refreshed, true);
        String rotatedCookie = refreshCookie(refreshed);

        // Logout clears cookie with Secure, HttpOnly, SameSite=Lax, Max-Age=0, Path=/api/v1/auth.
        ResponseEntity<Void> loggedOut = restTemplate.exchange(
                "/api/v1/auth/logout",
                HttpMethod.POST,
                new HttpEntity<>(prodRefreshHeaders(rotatedCookie, PROD_ORIGIN)),
                Void.class);
        assertThat(loggedOut.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        String clearedHeader = loggedOut.getHeaders().getFirst(HttpHeaders.SET_COOKIE);
        assertThat(clearedHeader)
                .contains("vetconnect_refresh=;")
                .contains("Max-Age=0")
                .contains("Path=/api/v1/auth")
                .contains("; Secure")
                .contains("; HttpOnly")
                .contains("SameSite=Lax");
    }

    private static HttpHeaders prodRefreshHeaders(String cookie, String origin) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setAccept(List.of(MediaType.APPLICATION_JSON));
        headers.set(HttpHeaders.COOKIE, REFRESH_COOKIE_NAME + "=" + cookie);
        headers.set(SecurityHeaders.CSRF_PROTECTION_HEADER, SecurityHeaders.CSRF_PROTECTION_VALUE);
        headers.set(HttpHeaders.ORIGIN, origin);
        return headers;
    }
}
