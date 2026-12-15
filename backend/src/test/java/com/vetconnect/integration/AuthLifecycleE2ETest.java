package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.data;
import static com.vetconnect.integration.IdentityApiTestSupport.error;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.refresh;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshCookie;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshRequestHeaders;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static com.vetconnect.integration.IdentityApiTestSupport.userId;
import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.identity.application.RefreshTokenGenerator;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Phase C3 end-to-end verification of the authentication lifecycle against real HTTP,
 * Spring Security filters, JWT validation, and PostgreSQL 16 persistence.
 */
class AuthLifecycleE2ETest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @Autowired
    private ApiTestClient restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private Environment environment;

    // -------------------------------------------------------------------------
    // A. Registration
    // -------------------------------------------------------------------------

    @Test
    void registrationStoresBcryptHashDefaultUserRoleActiveStatusAndNoPasswordLeak() {
        String phone = randomPhone();
        String email = "Farmer." + UUID.randomUUID().toString().substring(0, 8) + "@Example.UZ";

        ResponseEntity<Map> response = register(
                restTemplate, phone, PASSWORD, "Aziz", "Tursunov", email);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(response.getBody()).containsEntry("success", true);
        assertThat(response.getBody()).containsKey("timestamp");
        assertThat(response.getBody()).containsKey("correlationId");

        Map<String, Object> bodyData = data(response);
        assertThat(bodyData).containsEntry("tokenType", "Bearer");
        assertThat(bodyData).containsEntry("expiresInSeconds", 900);
        assertThat(bodyData.get("accessToken")).asString().isNotBlank();
        assertThat(bodyData).doesNotContainKey("refreshToken");

        @SuppressWarnings("unchecked")
        Map<String, Object> user = (Map<String, Object>) bodyData.get("user");
        assertThat(user)
                .containsEntry("phoneNumber", phone)
                .containsEntry("email", email.toLowerCase())
                .containsEntry("accountStatus", "ACTIVE")
                .doesNotContainKeys("password", "passwordHash");
        assertThat(user.get("roles")).isEqualTo(List.of("USER"));
        assertThat(response.getBody().toString()).doesNotContain(PASSWORD);

        Map<String, Object> dbRow = jdbcTemplate.queryForMap(
                "SELECT password_hash, account_status FROM users WHERE id = ?::uuid",
                (String) user.get("id"));
        String storedHash = (String) dbRow.get("password_hash");
        assertThat(storedHash).startsWith("$2");
        assertThat(passwordEncoder.matches(PASSWORD, storedHash)).isTrue();
        assertThat(dbRow.get("account_status")).isEqualTo("ACTIVE");
    }

    @Test
    void registrationRejectsDuplicateEmailCaseInsensitively() {
        String email = "Duplicate." + UUID.randomUUID().toString().substring(0, 8) + "@Example.com";
        ResponseEntity<Map> first = register(
                restTemplate, randomPhone(), PASSWORD, "First", "User", email);
        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ResponseEntity<Map> second = register(
                restTemplate, randomPhone(), PASSWORD, "Second", "User", email.toLowerCase());

        assertErrorEnvelope(second, HttpStatus.CONFLICT, "EMAIL_ALREADY_REGISTERED");
    }

    @Test
    void registrationRejectsInvalidInputsWithValidationErrorEnvelope() {
        ResponseEntity<Map> badEmail = register(
                restTemplate, randomPhone(), PASSWORD, "Ali", "Vali", "not-an-email");
        assertErrorEnvelope(badEmail, HttpStatus.BAD_REQUEST, "VALIDATION_ERROR");

        ResponseEntity<Map> noDigitPassword = register(
                restTemplate, randomPhone(), "OnlyLettersHere", "Ali", "Vali", null);
        assertErrorEnvelope(noDigitPassword, HttpStatus.BAD_REQUEST, "VALIDATION_ERROR");

        ResponseEntity<Map> noLetterPassword = register(
                restTemplate, randomPhone(), "12345678", "Ali", "Vali", null);
        assertErrorEnvelope(noLetterPassword, HttpStatus.BAD_REQUEST, "VALIDATION_ERROR");

        ResponseEntity<Map> blankName = register(
                restTemplate, randomPhone(), PASSWORD, "   ", "Vali", null);
        assertErrorEnvelope(blankName, HttpStatus.BAD_REQUEST, "VALIDATION_ERROR");

        ResponseEntity<Map> invalidPhone = register(
                restTemplate, "+1234567890", PASSWORD, "Ali", "Vali", null);
        assertErrorEnvelope(invalidPhone, HttpStatus.BAD_REQUEST, "VALIDATION_ERROR");
    }

    // -------------------------------------------------------------------------
    // B. Login
    // -------------------------------------------------------------------------

    @Test
    void loginReturnsAccessTokenAndHttpOnlyCookieWithoutExposingRefreshTokenInJson() {
        String phone = randomPhone();
        register(restTemplate, phone, PASSWORD, "Login", "User", null);

        ResponseEntity<Map> response = login(restTemplate, phone, PASSWORD);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("success", true);
        Map<String, Object> bodyData = data(response);
        assertThat(bodyData).containsEntry("tokenType", "Bearer");
        assertThat(bodyData).containsEntry("expiresInSeconds", 900);
        assertThat(bodyData.get("accessToken")).asString().isNotBlank();
        assertThat(bodyData).doesNotContainKey("refreshToken");
        assertThat(response.getBody().toString()).doesNotContain(PASSWORD);

        String setCookie = response.getHeaders().getFirst(HttpHeaders.SET_COOKIE);
        assertThat(setCookie)
                .contains("vetconnect_refresh=")
                .contains("HttpOnly")
                .contains("Path=/api/v1/auth")
                .contains("SameSite=Lax");
        assertThat(response.getBody().toString()).doesNotContain(refreshCookie(response));
    }

    @Test
    void loginRejectsInvalidInputAndInvalidCredentialsWithConsistentErrorContract() {
        ResponseEntity<Map> blankFields = restTemplate.postForEntity(
                "/api/v1/auth/login",
                Map.of("phoneNumber", "", "password", ""),
                Map.class);
        assertErrorEnvelope(blankFields, HttpStatus.BAD_REQUEST, "VALIDATION_ERROR");

        ResponseEntity<Map> malformedPhone = login(restTemplate, "not-a-phone", PASSWORD);
        assertErrorEnvelope(malformedPhone, HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS");

        ResponseEntity<Map> unknownAccount = login(restTemplate, randomPhone(), PASSWORD);
        assertErrorEnvelope(unknownAccount, HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS");
        assertThat(error(unknownAccount))
                .containsEntry("message", "Invalid phone number or password");

        String phone = randomPhone();
        register(restTemplate, phone, PASSWORD, "Wrong", "Pass", null);
        ResponseEntity<Map> wrongPassword = login(restTemplate, phone, "WrongPassword1");
        assertErrorEnvelope(wrongPassword, HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS");
        assertThat(error(wrongPassword))
                .containsEntry("message", "Invalid phone number or password");
    }

    // -------------------------------------------------------------------------
    // C. Authenticated Requests & Authorization
    // -------------------------------------------------------------------------

    @Test
    void authenticatedRequestsRejectInvalidWrongIssuerWrongKeyTamperedAndAlgNoneJwts() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Jwt", "Tester", null);
        UUID id = userId(registered);
        String validToken = accessToken(registered);

        assertThat(getMe(validToken).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertErrorEnvelope(
                restTemplate.getForEntity("/api/v1/users/me", Map.class),
                HttpStatus.UNAUTHORIZED,
                "UNAUTHORIZED");

        String wrongIssuer = Jwts.builder()
                .subject(id.toString())
                .issuer("wrong-issuer")
                .issuedAt(Date.from(Instant.now().minusSeconds(10)))
                .expiration(Date.from(Instant.now().plusSeconds(600)))
                .claim("roles", List.of("USER"))
                .signWith(Keys.hmacShaKeyFor(
                        environment.getRequiredProperty("vetconnect.security.jwt.secret")
                                .getBytes(StandardCharsets.UTF_8)))
                .compact();
        assertErrorEnvelope(getMe(wrongIssuer), HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");

        String wrongKey = Jwts.builder()
                .subject(id.toString())
                .issuer(environment.getRequiredProperty("vetconnect.security.jwt.issuer"))
                .issuedAt(Date.from(Instant.now().minusSeconds(10)))
                .expiration(Date.from(Instant.now().plusSeconds(600)))
                .claim("roles", List.of("USER"))
                .signWith(Keys.hmacShaKeyFor(
                        "another-completely-different-signing-key-32b".getBytes(StandardCharsets.UTF_8)))
                .compact();
        assertErrorEnvelope(getMe(wrongKey), HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");

        String[] parts = validToken.split("\\.");
        String forgedPayload = Base64.getUrlEncoder().withoutPadding().encodeToString(
                ("{\"sub\":\"" + id + "\",\"roles\":[\"ADMIN\"],\"iss\":\"vetconnect-test\"}")
                        .getBytes(StandardCharsets.UTF_8));
        String tamperedPayloadToken = parts[0] + "." + forgedPayload + "." + parts[2];
        assertErrorEnvelope(getMe(tamperedPayloadToken), HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");

        String algNoneHeader = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"alg\":\"none\"}".getBytes(StandardCharsets.UTF_8));
        String algNoneToken = algNoneHeader + "." + parts[1] + ".";
        assertErrorEnvelope(getMe(algNoneToken), HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
    }

    @Test
    void unsupportedAlgorithmAndMalformedTokenFormatsAreRejectedWithoutInternalDetail() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Jwt", "Algorithm", null);
        String validToken = accessToken(registered);
        String[] parts = validToken.split("\\.");

        // Asymmetric header on an HMAC token: the server only accepts its own HMAC algorithm.
        String rs256Header = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"alg\":\"RS256\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));
        ResponseEntity<Map> rs256 = getMe(rs256Header + "." + parts[1] + "." + parts[2]);
        assertErrorEnvelope(rs256, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");

        // Algorithm confusion: HS512 header with an HS256 signature must not verify.
        String hs512Header = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"alg\":\"HS512\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));
        ResponseEntity<Map> hs512 = getMe(hs512Header + "." + parts[1] + "." + parts[2]);
        assertErrorEnvelope(hs512, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");

        // Malformed token formats must fail closed with the same generic envelope.
        for (String malformed : List.of("not-a-jwt", "a.b", "a.b.c", "...", "")) {
            ResponseEntity<Map> response = getMe(malformed);
            assertErrorEnvelope(response, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
            assertThat(response.getBody().toString())
                    .as("No internal parser detail may leak for %s", malformed)
                    .doesNotContain("io.jsonwebtoken")
                    .doesNotContain("Exception")
                    .doesNotContain("at com.vetconnect");
        }
    }

    @Test
    void roleRestrictionsEnforceUserProviderAndAdminBoundaries() {
        ResponseEntity<Map> regularUser = register(
                restTemplate, randomPhone(), PASSWORD, "Role", "User", null);
        String userToken = accessToken(regularUser);

        ResponseEntity<Map> adminAttempt = restTemplate.exchange(
                "/api/v1/admin/identity/provider-applications",
                HttpMethod.GET,
                new HttpEntity<>(bearer(userToken)),
                Map.class);
        assertErrorEnvelope(adminAttempt, HttpStatus.FORBIDDEN, "FORBIDDEN");

        ResponseEntity<Map> providerAttempt = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile/me",
                HttpMethod.GET,
                new HttpEntity<>(bearer(userToken)),
                Map.class);
        assertErrorEnvelope(providerAttempt, HttpStatus.FORBIDDEN, "FORBIDDEN");

        String adminPhone = insertAdmin();
        String adminToken = accessToken(login(restTemplate, adminPhone, "AdminPassword1"));
        ResponseEntity<Map> adminSuccess = restTemplate.exchange(
                "/api/v1/admin/identity/provider-applications?page=0&size=5",
                HttpMethod.GET,
                new HttpEntity<>(bearer(adminToken)),
                Map.class);
        assertThat(adminSuccess.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void blockedAccountCannotRefreshAndBlockingRevokesAllExistingRefreshTokens() {
        String phone = randomPhone();
        ResponseEntity<Map> firstSession = register(
                restTemplate, phone, PASSWORD, "Block", "Me", null);
        ResponseEntity<Map> secondSession = login(restTemplate, phone, PASSWORD);
        UUID id = userId(firstSession);

        jdbcTemplate.update(
                "UPDATE users SET account_status = 'BLOCKED' WHERE id = ?::uuid",
                id.toString());

        ResponseEntity<Map> refreshResponse = refresh(restTemplate, refreshCookie(firstSession));
        assertErrorEnvelope(refreshResponse, HttpStatus.FORBIDDEN, "ACCOUNT_BLOCKED");

        // All sessions belonging to the blocked user must be revoked in the database.
        Integer remainingActive = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE user_id = ?::uuid AND revoked_at IS NULL",
                Integer.class,
                id.toString());
        assertThat(remainingActive).isZero();

        // Even the second session's token is now revoked and rejected.
        ResponseEntity<Map> secondRefresh = refresh(restTemplate, refreshCookie(secondSession));
        assertThat(secondRefresh.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    // -------------------------------------------------------------------------
    // D. Logout
    // -------------------------------------------------------------------------

    @Test
    void logoutRevokesTokenInDatabaseClearsCookieAndIsIdempotent() {
        String phone = randomPhone();
        ResponseEntity<Map> loggedIn = register(
                restTemplate, phone, PASSWORD, "Logout", "Idempotent", null);
        String cookie = refreshCookie(loggedIn);
        String tokenHash = RefreshTokenGenerator.hash(cookie);

        ResponseEntity<Void> firstLogout = restTemplate.exchange(
                "/api/v1/auth/logout",
                HttpMethod.POST,
                new HttpEntity<>(refreshRequestHeaders(cookie)),
                Void.class);
        assertThat(firstLogout.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        String clearedHeader = firstLogout.getHeaders().getFirst(HttpHeaders.SET_COOKIE);
        assertThat(clearedHeader)
                .contains("vetconnect_refresh=;")
                .contains("Max-Age=0")
                .contains("Path=/api/v1/auth")
                .contains("HttpOnly")
                .contains("SameSite=Lax");

        Map<String, Object> dbRow = jdbcTemplate.queryForMap(
                "SELECT revoked_at, replaced_by_token_id FROM refresh_tokens WHERE token_hash = ?",
                tokenHash);
        assertThat(dbRow.get("revoked_at")).isNotNull();
        assertThat(dbRow.get("replaced_by_token_id")).isNull();

        // Idempotent second logout with the same cookie and logout without any cookie.
        ResponseEntity<Void> secondLogout = restTemplate.exchange(
                "/api/v1/auth/logout",
                HttpMethod.POST,
                new HttpEntity<>(refreshRequestHeaders(cookie)),
                Void.class);
        assertThat(secondLogout.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(secondLogout.getHeaders().getFirst(HttpHeaders.SET_COOKIE))
                .contains("Max-Age=0");

        ResponseEntity<Void> cookieLessLogout = restTemplate.exchange(
                "/api/v1/auth/logout",
                HttpMethod.POST,
                new HttpEntity<>(IdentityApiTestSupport.csrfOnlyHeaders()),
                Void.class);
        assertThat(cookieLessLogout.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(cookieLessLogout.getHeaders().getFirst(HttpHeaders.SET_COOKIE))
                .contains("Max-Age=0");

        // Reusing the logged-out refresh token is rejected.
        ResponseEntity<Map> replay = refresh(restTemplate, cookie);
        assertErrorEnvelope(replay, HttpStatus.UNAUTHORIZED, "REFRESH_TOKEN_REUSE_DETECTED");
    }

    private ResponseEntity<Map> getMe(String token) {
        return restTemplate.exchange(
                "/api/v1/users/me",
                HttpMethod.GET,
                new HttpEntity<>(bearer(token)),
                Map.class);
    }

    private static void assertErrorEnvelope(
            ResponseEntity<Map> response,
            HttpStatus expectedStatus,
            String expectedCode
    ) {
        assertThat(response.getStatusCode()).isEqualTo(expectedStatus);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(response.getBody()).containsKey("timestamp");
        assertThat(error(response)).containsEntry("code", expectedCode);
        assertThat(error(response).get("message")).asString().isNotBlank();
    }

    private String insertAdmin() {
        String phone = randomPhone();
        UUID adminId = UUID.randomUUID();
        jdbcTemplate.update(
                """
                INSERT INTO users (id, phone_number, email, password_hash,
                                   first_name, last_name, account_status)
                VALUES (?::uuid, ?, NULL, ?, 'Platform', 'Admin', 'ACTIVE')
                """,
                adminId.toString(),
                phone,
                passwordEncoder.encode("AdminPassword1"));
        jdbcTemplate.update(
                """
                INSERT INTO user_roles (user_id, role_id)
                SELECT ?::uuid, id FROM roles WHERE name = 'ADMIN'
                """,
                adminId.toString());
        return phone;
    }
}
