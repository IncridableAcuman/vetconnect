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

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

class IdentityAuthIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Test
    void registrationPersistsNormalizedActiveUserWithUserRole() {
        String phone = randomPhone();

        ResponseEntity<Map> response = register(
                restTemplate, phone, PASSWORD, "Alisher", "Karimov", "Alisher@Example.com");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        Map<String, Object> data = data(response);
        assertThat(data).containsEntry("tokenType", "Bearer");
        assertThat(data).containsEntry("expiresInSeconds", 900);

        @SuppressWarnings("unchecked")
        Map<String, Object> user = (Map<String, Object>) data.get("user");
        assertThat(user).containsEntry("phoneNumber", phone);
        assertThat(user).containsEntry("email", "alisher@example.com");
        assertThat(user).containsEntry("accountStatus", "ACTIVE");
        assertThat(user).doesNotContainKey("passwordHash");
        @SuppressWarnings("unchecked")
        List<String> registeredRoles = (List<String>) user.get("roles");
        assertThat(registeredRoles).containsExactly("USER");

        String storedPhone = jdbcTemplate.queryForObject(
                "SELECT phone_number FROM users WHERE id = ?::uuid",
                String.class,
                (String) user.get("id")
        );
        String storedHash = jdbcTemplate.queryForObject(
                "SELECT password_hash FROM users WHERE id = ?::uuid",
                String.class,
                (String) user.get("id")
        );
        assertThat(storedPhone).isEqualTo(phone);
        assertThat(storedHash).isNotEqualTo(PASSWORD);
        assertThat(passwordEncoder.matches(PASSWORD, storedHash)).isTrue();

        ResponseEntity<Map> me = restTemplate.exchange(
                "/api/v1/users/me",
                HttpMethod.GET,
                new HttpEntity<>(bearer(accessToken(response))),
                Map.class
        );
        assertThat(me.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(me)).containsEntry("phoneNumber", phone);
    }

    @Test
    void duplicatePhoneRegistrationIsRejected() {
        String phone = randomPhone();
        register(restTemplate, phone, PASSWORD, "One", "User", null);

        ResponseEntity<Map> duplicate = register(
                restTemplate, phone, PASSWORD, "Two", "User", null);

        assertThat(duplicate.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(error(duplicate)).containsEntry("code", "PHONE_NUMBER_ALREADY_REGISTERED");
    }

    @Test
    void invalidCredentialsUseGenericMessage() {
        String phone = randomPhone();
        register(restTemplate, phone, PASSWORD, "One", "User", null);

        ResponseEntity<Map> wrongPassword = login(restTemplate, phone, "WrongPassword1");
        ResponseEntity<Map> unknownPhone = login(restTemplate, randomPhone(), PASSWORD);

        assertThat(wrongPassword.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(unknownPhone.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(error(wrongPassword)).containsEntry("code", "INVALID_CREDENTIALS");
        assertThat(error(unknownPhone))
                .containsEntry("code", "INVALID_CREDENTIALS")
                .containsEntry("message", "Invalid phone number or password");
    }

    @Test
    void blockedUserCannotLoginOrReuseAnExistingAccessToken() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Blocked", "User", null);
        String token = accessToken(registered);

        jdbcTemplate.update(
                "UPDATE users SET account_status = 'BLOCKED' WHERE phone_number = ?", phone);

        ResponseEntity<Map> loginResponse = login(restTemplate, phone, PASSWORD);
        assertThat(loginResponse.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(error(loginResponse)).containsEntry("code", "ACCOUNT_BLOCKED");

        ResponseEntity<Map> protectedRequest = restTemplate.exchange(
                "/api/v1/users/me",
                HttpMethod.GET,
                new HttpEntity<>(bearer(token)),
                Map.class
        );
        assertThat(protectedRequest.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(error(protectedRequest)).containsEntry("code", "ACCOUNT_BLOCKED");
    }

    @Test
    void refreshRotatesTokenAndDetectsReuseAcrossTheFamily() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Refresh", "User", null);
        String firstCookie = refreshCookie(registered);
        assertThat(firstCookie).isNotBlank();

        ResponseEntity<Map> rotated = refresh(restTemplate, firstCookie);
        assertThat(rotated.getStatusCode()).isEqualTo(HttpStatus.OK);
        String secondCookie = refreshCookie(rotated);
        assertThat(secondCookie).isNotBlank().isNotEqualTo(firstCookie);
        assertThat(accessToken(rotated)).isNotBlank();

        ResponseEntity<Map> replay = refresh(restTemplate, firstCookie);
        assertThat(replay.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(error(replay)).containsEntry("code", "REFRESH_TOKEN_REUSE_DETECTED");

        // Replaying any consumed token revokes the family, so the rotated token is also
        // rejected as revoked rather than merely invalid.
        ResponseEntity<Map> familyRevoked = refresh(restTemplate, secondCookie);
        assertThat(familyRevoked.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(error(familyRevoked))
                .containsEntry("code", "REFRESH_TOKEN_REUSE_DETECTED");
    }

    @Test
    void refreshRequiresCsrfHeaderAndAllowedOrigin() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Csrf", "User", null);
        String cookie = refreshCookie(registered);

        HttpHeaders cookieOnly = new HttpHeaders();
        cookieOnly.setContentType(org.springframework.http.MediaType.APPLICATION_JSON);
        cookieOnly.set(HttpHeaders.COOKIE,
                IdentityApiTestSupport.REFRESH_COOKIE_NAME + "=" + cookie);

        ResponseEntity<String> missingHeader = restTemplate.exchange(
                "/api/v1/auth/refresh",
                HttpMethod.POST,
                new HttpEntity<>(cookieOnly),
                String.class
        );
        assertThat(missingHeader.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(missingHeader.getBody()).contains("CSRF_VALIDATION_FAILED");

        // A foreign Origin is rejected by the credentialed CORS configuration before
        // the request reaches the application, which is an additional CSRF defense.
        HttpHeaders foreignOrigin = refreshRequestHeaders(cookie);
        foreignOrigin.set(HttpHeaders.ORIGIN, "https://evil.example");
        ResponseEntity<String> foreignOriginResponse = restTemplate.exchange(
                "/api/v1/auth/refresh",
                HttpMethod.POST,
                new HttpEntity<>(foreignOrigin),
                String.class
        );
        assertThat(foreignOriginResponse.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void logoutRevokesTheRefreshToken() {
        String phone = randomPhone();
        register(restTemplate, phone, PASSWORD, "Logout", "User", null);
        ResponseEntity<Map> loggedIn = login(restTemplate, phone, PASSWORD);
        String cookie = refreshCookie(loggedIn);

        ResponseEntity<Void> logout = restTemplate.exchange(
                "/api/v1/auth/logout",
                HttpMethod.POST,
                new HttpEntity<>(refreshRequestHeaders(cookie)),
                Void.class
        );
        assertThat(logout.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(logout.getHeaders().getFirst(HttpHeaders.SET_COOKIE)).contains("Max-Age=0");

        ResponseEntity<Map> afterLogout = refresh(restTemplate, cookie);
        assertThat(afterLogout.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void protectedEndpointsRequireAuthentication() {
        ResponseEntity<Map> response = restTemplate.getForEntity(
                "/api/v1/users/me", Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(error(response)).containsEntry("code", "UNAUTHORIZED");
    }

    @Test
    void regularUserCannotAccessAdminEndpoints() {
        ResponseEntity<Map> registered = register(
                restTemplate, randomPhone(), PASSWORD, "Regular", "User", null);

        ResponseEntity<Map> response = restTemplate.exchange(
                "/api/v1/admin/identity/provider-applications",
                HttpMethod.GET,
                new HttpEntity<>(bearer(accessToken(registered))),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void profileUpdateOnlyAffectsAuthenticatedUser() {
        ResponseEntity<Map> first = register(
                restTemplate, randomPhone(), PASSWORD, "First", "User", null);
        ResponseEntity<Map> second = register(
                restTemplate, randomPhone(), PASSWORD, "Second", "User", null);

        String firstToken = accessToken(first);
        UUID firstUserId = userId(first);
        UUID secondUserId = userId(second);

        Map<String, Object> body = Map.of(
                "id", secondUserId.toString(),
                "firstName", "Renamed",
                "lastName", "Owner",
                "email", "renamed@example.com"
        );
        ResponseEntity<Map> updated = restTemplate.exchange(
                "/api/v1/users/me",
                HttpMethod.PUT,
                new HttpEntity<>(body, bearer(firstToken)),
                Map.class
        );

        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(updated)).containsEntry("id", firstUserId.toString());
        assertThat(data(updated)).containsEntry("firstName", "Renamed");

        ResponseEntity<Map> secondProfile = restTemplate.exchange(
                "/api/v1/users/me",
                HttpMethod.GET,
                new HttpEntity<>(bearer(accessToken(second))),
                Map.class
        );
        assertThat(data(secondProfile)).containsEntry("firstName", "Second");
    }

    @Test
    void providerApplicationApprovalGrantsProviderRoleTransactionally() {
        String applicantPhone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, applicantPhone, PASSWORD, "Future", "Provider", null);
        String applicantToken = accessToken(registered);

        ResponseEntity<Map> submitted = restTemplate.exchange(
                "/api/v1/users/me/provider-applications",
                HttpMethod.POST,
                new HttpEntity<>(
                        Map.of("applicationNote", "Veterinary diploma attached"),
                        bearer(applicantToken)),
                Map.class
        );
        assertThat(submitted.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(data(submitted)).containsEntry("status", "PENDING");
        String applicationId = (String) data(submitted).get("id");

        ResponseEntity<Map> duplicate = restTemplate.exchange(
                "/api/v1/users/me/provider-applications",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("applicationNote", "Second try"),
                        bearer(applicantToken)),
                Map.class
        );
        assertThat(duplicate.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(error(duplicate))
                .containsEntry("code", "PROVIDER_APPLICATION_ALREADY_PENDING");

        ResponseEntity<Map> nonAdminReview = restTemplate.exchange(
                "/api/v1/admin/identity/provider-applications/" + applicationId + "/approve",
                HttpMethod.POST,
                new HttpEntity<>(bearer(applicantToken)),
                Map.class
        );
        assertThat(nonAdminReview.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        String adminPhone = insertAdmin();
        ResponseEntity<Map> adminLogin = login(restTemplate, adminPhone, "AdminPassword1");
        assertThat(adminLogin.getStatusCode()).isEqualTo(HttpStatus.OK);
        String adminToken = accessToken(adminLogin);

        ResponseEntity<Map> queue = restTemplate.exchange(
                "/api/v1/admin/identity/provider-applications?status=PENDING&page=0&size=50",
                HttpMethod.GET,
                new HttpEntity<>(bearer(adminToken)),
                Map.class
        );
        assertThat(queue.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat((List<?>) data(queue).get("items")).isNotEmpty();

        ResponseEntity<Map> approved = restTemplate.exchange(
                "/api/v1/admin/identity/provider-applications/" + applicationId + "/approve",
                HttpMethod.POST,
                new HttpEntity<>(bearer(adminToken)),
                Map.class
        );
        assertThat(approved.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(approved)).containsEntry("status", "APPROVED");
        assertThat(data(approved).get("reviewedBy")).isNotNull();

        ResponseEntity<Map> repeatedReview = restTemplate.exchange(
                "/api/v1/admin/identity/provider-applications/" + applicationId + "/approve",
                HttpMethod.POST,
                new HttpEntity<>(bearer(adminToken)),
                Map.class
        );
        assertThat(repeatedReview.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(error(repeatedReview))
                .containsEntry("code", "INVALID_STATE_TRANSITION");

        ResponseEntity<Map> applicantLogin = login(restTemplate, applicantPhone, PASSWORD);
        @SuppressWarnings("unchecked")
        Map<String, Object> applicant = (Map<String, Object>) data(applicantLogin).get("user");
        @SuppressWarnings("unchecked")
        List<String> applicantRoles = (List<String>) applicant.get("roles");
        assertThat(applicantRoles).contains("USER", "PROVIDER");

        ResponseEntity<Map> resubmitted = restTemplate.exchange(
                "/api/v1/users/me/provider-applications",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("applicationNote", "Again"),
                        bearer(accessToken(applicantLogin))),
                Map.class
        );
        assertThat(resubmitted.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(error(resubmitted)).containsEntry("code", "ALREADY_PROVIDER");
    }

    @Test
    void rejectionRequiresAReasonAndAllowsReapplication() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Rejected", "Applicant", null);
        String userToken = accessToken(registered);

        ResponseEntity<Map> submitted = restTemplate.exchange(
                "/api/v1/users/me/provider-applications",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("applicationNote", "Please review"),
                        bearer(userToken)),
                Map.class
        );
        String applicationId = (String) data(submitted).get("id");

        String adminPhone = insertAdmin();
        String adminToken = accessToken(login(restTemplate, adminPhone, "AdminPassword1"));

        ResponseEntity<Map> missingReason = restTemplate.exchange(
                "/api/v1/admin/identity/provider-applications/" + applicationId + "/reject",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", "  "), bearer(adminToken)),
                Map.class
        );
        assertThat(missingReason.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        ResponseEntity<Map> rejected = restTemplate.exchange(
                "/api/v1/admin/identity/provider-applications/" + applicationId + "/reject",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", "Documents are incomplete"),
                        bearer(adminToken)),
                Map.class
        );
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(rejected)).containsEntry("status", "REJECTED")
                .containsEntry("rejectionReason", "Documents are incomplete");

        ResponseEntity<Map> mine = restTemplate.exchange(
                "/api/v1/users/me/provider-applications",
                HttpMethod.GET,
                new HttpEntity<>(bearer(userToken)),
                Map.class
        );
        assertThat(mine.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat((List<?>) mine.getBody().get("data")).hasSize(1);

        ResponseEntity<Map> reapplication = restTemplate.exchange(
                "/api/v1/users/me/provider-applications",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("applicationNote", "Updated documents"),
                        bearer(userToken)),
                Map.class
        );
        assertThat(reapplication.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(data(reapplication)).containsEntry("status", "PENDING");
    }

    @Test
    void identitySchemaAndSeededRolesAreCorrect() {
        List<String> tables = jdbcTemplate.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'",
                String.class
        );
        assertThat(tables).contains(
                "users", "roles", "user_roles", "refresh_tokens", "provider_applications");

        List<String> roles = jdbcTemplate.queryForList(
                "SELECT name FROM roles ORDER BY name", String.class);
        assertThat(roles).containsExactly("ADMIN", "PROVIDER", "USER");

        List<String> userColumns = jdbcTemplate.queryForList(
                """
                SELECT column_name FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = 'users'
                """,
                String.class
        );
        assertThat(userColumns).contains(
                "phone_number", "email", "password_hash", "first_name", "last_name",
                "account_status", "created_at", "updated_at");
        assertThat(userColumns).doesNotContain("full_name");

        List<String> indexes = jdbcTemplate.queryForList(
                """
                SELECT indexname FROM pg_indexes
                WHERE schemaname = 'public'
                """,
                String.class
        );
        assertThat(indexes).contains(
                "uq_users_phone_number",
                "uq_users_email_lower",
                "uq_refresh_tokens_token_hash",
                "uq_provider_applications_pending_user");

        Integer refreshTokenForeignKeys = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM information_schema.table_constraints
                WHERE table_schema = 'public' AND table_name = 'refresh_tokens'
                  AND constraint_type = 'FOREIGN KEY'
                """,
                Integer.class
        );
        assertThat(refreshTokenForeignKeys).isEqualTo(1);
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
                passwordEncoder.encode("AdminPassword1")
        );
        jdbcTemplate.update(
                """
                INSERT INTO user_roles (user_id, role_id)
                SELECT ?::uuid, id FROM roles WHERE name = 'ADMIN'
                """,
                adminId.toString()
        );
        return phone;
    }
}
