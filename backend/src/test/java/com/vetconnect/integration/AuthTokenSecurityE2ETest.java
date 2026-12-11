package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.refresh;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshCookie;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static com.vetconnect.integration.IdentityApiTestSupport.userId;
import static org.assertj.core.api.Assertions.assertThat;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;

/**
 * M06.6 auth-token security E2E (spec §4A/§5): real HTTP + real JWT filter.
 * Refresh cookies are HttpOnly and scoped; secrets never appear in bodies;
 * expired, tampered, unknown-subject and refresh-as-access tokens are 401.
 */
class AuthTokenSecurityE2ETest extends AbstractPostgresIntegrationTest {

    private record Session(UUID userId, String phone, String accessToken, String refreshCookie) {
    }

    private static final String PASSWORD = "Password123";

    @Autowired private TestRestTemplate restTemplate;
    @Autowired private Environment environment;

    @Test
    void loginAndRegisterResponsesUseHttpOnlyCookieAndNeverExposeSecrets() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Cookie", "User", null);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertCookieAttributes(registered);
        assertNoSecrets(registered, phone);

        ResponseEntity<Map> loggedIn = login(restTemplate, phone, PASSWORD);
        assertThat(loggedIn.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertCookieAttributes(loggedIn);
        assertNoSecrets(loggedIn, phone);

        ResponseEntity<Map> refreshed = refresh(restTemplate, refreshCookie(registered));
        assertThat(refreshed.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertCookieAttributes(refreshed);
        assertNoSecrets(refreshed, phone);
    }

    @Test
    void expiredAccessTokenIsRejectedWith401AndNoStackTrace() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Expired", "User", null);
        UUID id = userId(registered);
        Instant now = Instant.now();
        String expired = craftToken(id, now.minusSeconds(7200), now.minusSeconds(3600));

        ResponseEntity<String> response = restTemplate.exchange(
                "/api/v1/users/me", HttpMethod.GET,
                new HttpEntity<>(bearer(expired)), String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(response.getBody())
                .contains("UNAUTHORIZED")
                .doesNotContain("stackTrace")
                .doesNotContain("java.lang");
    }

    @Test
    void invalidTamperedAndRefreshTokensAreRejectedAsAccessTokens() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Tamper", "User", null);
        String valid = accessToken(registered);

        String garbage = restTemplate.exchange(
                "/api/v1/users/me", HttpMethod.GET,
                new HttpEntity<>(bearer("not-a-jwt")), String.class).getStatusCode()
                .equals(HttpStatus.UNAUTHORIZED) ? "rejected" : "accepted";
        assertThat(garbage).isEqualTo("rejected");

        String[] parts = valid.split("\\.");
        String tampered = parts[0] + "." + parts[1] + "."
                + Base64.getUrlEncoder().withoutPadding().encodeToString(new byte[32]);
        assertThat(getMe(tampered)).isEqualTo(HttpStatus.UNAUTHORIZED);

        // The opaque refresh token is a cookie credential, never a bearer token.
        assertThat(getMe(refreshCookie(registered))).isEqualTo(HttpStatus.UNAUTHORIZED);

        // The untouched token still works (no global state was damaged).
        assertThat(getMe(valid)).isEqualTo(HttpStatus.OK);
    }

    @Test
    void validlySignedTokenForUnknownUserIsRejected() {
        Instant now = Instant.now();
        String ghost = craftToken(UUID.randomUUID(), now.minusSeconds(60), now.plusSeconds(600));

        ResponseEntity<String> response = restTemplate.exchange(
                "/api/v1/users/me", HttpMethod.GET,
                new HttpEntity<>(bearer(ghost)), String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(response.getBody()).contains("UNAUTHORIZED");
    }

    @Test
    void registrationValidationRejectsWeakPasswordInvalidPhoneAndOversizedName() {
        ResponseEntity<Map> weakPassword = registerRaw(randomPhone(), "abc1", "Weak", "Pass", null);
        assertThat(weakPassword.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(errorCode(weakPassword)).isEqualTo("VALIDATION_ERROR");

        ResponseEntity<Map> invalidPhone = registerRaw("12345", PASSWORD, "Bad", "Phone", null);
        assertThat(invalidPhone.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        ResponseEntity<Map> oversizedName = registerRaw(
                randomPhone(), PASSWORD, "A".repeat(61), "Name", null);
        assertThat(oversizedName.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(errorCode(oversizedName)).isEqualTo("VALIDATION_ERROR");
    }

    private HttpStatusCode getMe(String token) {
        return restTemplate.exchange(
                "/api/v1/users/me", HttpMethod.GET,
                new HttpEntity<>(bearer(token)), String.class).getStatusCode();
    }

    private String craftToken(UUID subject, Instant issuedAt, Instant expiresAt) {
        String secret = environment.getProperty("vetconnect.security.jwt.secret");
        String issuer = environment.getProperty("vetconnect.security.jwt.issuer");
        assertThat(secret).isNotBlank();
        assertThat(issuer).isNotBlank();
        SecretKey key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        return Jwts.builder()
                .subject(subject.toString())
                .issuer(issuer)
                .issuedAt(Date.from(issuedAt))
                .expiration(Date.from(expiresAt))
                .claim("roles", List.of("USER"))
                .signWith(key)
                .compact();
    }

    private ResponseEntity<Map> registerRaw(
            String phone, String password, String firstName, String lastName, String email) {
        return restTemplate.postForEntity("/api/v1/auth/register", Map.of(
                "phoneNumber", phone,
                "password", password,
                "firstName", firstName,
                "lastName", lastName,
                "email", email == null ? "" : email), Map.class);
    }

    private static void assertCookieAttributes(ResponseEntity<?> response) {
        List<String> cookies = response.getHeaders().get(HttpHeaders.SET_COOKIE);
        assertThat(cookies).as("refresh cookie present").isNotEmpty();
        String joined = String.join(";", cookies);
        assertThat(joined)
                .contains("vetconnect_refresh=")
                .contains("HttpOnly")
                .contains("Path=/api/v1/auth")
                .contains("SameSite=Lax");
    }

    private static void assertNoSecrets(ResponseEntity<Map> response, String phone) {
        String body = String.valueOf(response.getBody());
        assertThat(body)
                .doesNotContain(PASSWORD)
                .doesNotContain("passwordHash")
                .doesNotContain("refreshToken")
                .doesNotContain("tokenHash");
        Session session = new Session(userId(response), phone, accessToken(response), null);
        assertThat(session.accessToken()).isNotBlank();
    }

    private static String errorCode(ResponseEntity<Map> response) {
        if (response.getBody() == null) {
            return null;
        }
        Object error = response.getBody().get("error");
        return error instanceof Map<?, ?> map ? String.valueOf(map.get("code")) : null;
    }
}
