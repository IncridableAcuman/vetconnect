package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Phase C5.6.3 authorization matrix over real HTTP: GUEST, USER, PROVIDER and
 * ADMIN against public, authenticated, owner, provider and admin endpoints.
 *
 * <p>The important contract proven here is that holding {@code ADMIN} does not
 * grant business endpoints that require {@code USER} or {@code PROVIDER}, and
 * that {@code USER}/{@code PROVIDER} never reach admin endpoints.</p>
 */
class RbacAuthorizationMatrixE2ETest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @Autowired
    private ApiTestClient restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Test
    void guestIsRejectedOnEveryAuthenticatedEndpoint() {
        assertStatus("/api/v1/users/me", HttpMethod.GET, null, HttpStatus.UNAUTHORIZED);
        assertStatus("/api/v1/my/livestock", HttpMethod.GET, null, HttpStatus.UNAUTHORIZED);
        assertStatus("/api/v1/provider/veterinary-profile/me", HttpMethod.GET, null,
                HttpStatus.UNAUTHORIZED);
        assertStatus("/api/v1/provider/pharmacies", HttpMethod.GET, null, HttpStatus.UNAUTHORIZED);
        assertStatus("/api/v1/admin/users", HttpMethod.GET, null, HttpStatus.UNAUTHORIZED);
        assertStatus("/api/v1/admin/dashboard", HttpMethod.GET, null, HttpStatus.UNAUTHORIZED);
    }

    @Test
    void publicEndpointsStayReadableForEveryRole() {
        assertStatus("/api/v1/health", HttpMethod.GET, null, HttpStatus.OK);
        assertStatus("/api/v1/livestock", HttpMethod.GET, null, HttpStatus.OK);
        assertStatus("/api/v1/veterinarians", HttpMethod.GET, null, HttpStatus.OK);
        assertStatus("/api/v1/pharmacies", HttpMethod.GET, null, HttpStatus.OK);
        assertStatus("/api/v1/locations/regions", HttpMethod.GET, null, HttpStatus.OK);
    }

    @Test
    void userRoleReachesUserEndpointsButNotProviderOrAdminEndpoints() {
        String token = accessToken(register(
                restTemplate, randomPhone(), PASSWORD, "Matrix", "User", null));

        assertStatus("/api/v1/users/me", HttpMethod.GET, token, HttpStatus.OK);
        assertStatus("/api/v1/my/livestock", HttpMethod.GET, token, HttpStatus.OK);

        assertStatus("/api/v1/provider/veterinary-profile/me", HttpMethod.GET, token,
                HttpStatus.FORBIDDEN);
        assertStatus("/api/v1/provider/pharmacies", HttpMethod.GET, token, HttpStatus.FORBIDDEN);
        assertStatus("/api/v1/admin/users", HttpMethod.GET, token, HttpStatus.FORBIDDEN);
        assertStatus("/api/v1/admin/livestock", HttpMethod.GET, token, HttpStatus.FORBIDDEN);
        assertStatus("/api/v1/admin/dashboard", HttpMethod.GET, token, HttpStatus.FORBIDDEN);
        assertStatus("/api/v1/admin/activity-log", HttpMethod.GET, token, HttpStatus.FORBIDDEN);
    }

    @Test
    void providerRoleReachesProviderAndOwnerEndpointsButNotAdminEndpoints() {
        String token = accessToken(login(restTemplate, insertUserWithRole("PROVIDER"), PASSWORD));

        assertStatus("/api/v1/users/me", HttpMethod.GET, token, HttpStatus.OK);
        assertStatus("/api/v1/my/livestock", HttpMethod.GET, token, HttpStatus.OK);
        // A provider without a profile gets 404, never 401/403.
        assertStatus("/api/v1/provider/veterinary-profile/me", HttpMethod.GET, token,
                HttpStatus.NOT_FOUND);
        assertStatus("/api/v1/provider/pharmacies", HttpMethod.GET, token, HttpStatus.OK);

        assertStatus("/api/v1/admin/users", HttpMethod.GET, token, HttpStatus.FORBIDDEN);
        assertStatus("/api/v1/admin/livestock", HttpMethod.GET, token, HttpStatus.FORBIDDEN);
        assertStatus("/api/v1/admin/dashboard", HttpMethod.GET, token, HttpStatus.FORBIDDEN);
    }

    @Test
    void adminRoleReachesAdminEndpointsButNotUserOrProviderBusinessEndpoints() {
        String token = accessToken(login(restTemplate, insertUserWithRole("ADMIN"), PASSWORD));

        assertStatus("/api/v1/users/me", HttpMethod.GET, token, HttpStatus.OK);
        assertStatus("/api/v1/admin/users", HttpMethod.GET, token, HttpStatus.OK);
        assertStatus("/api/v1/admin/dashboard", HttpMethod.GET, token, HttpStatus.OK);
        assertStatus("/api/v1/admin/activity-log", HttpMethod.GET, token, HttpStatus.OK);

        // ADMIN must not inherit USER/PROVIDER business permissions.
        assertStatus("/api/v1/my/livestock", HttpMethod.GET, token, HttpStatus.FORBIDDEN);
        assertStatus("/api/v1/provider/veterinary-profile/me", HttpMethod.GET, token,
                HttpStatus.FORBIDDEN);
        assertStatus("/api/v1/provider/pharmacies", HttpMethod.GET, token, HttpStatus.FORBIDDEN);
    }

    @Test
    void adminModerationEndpointsRejectNonAdminRoles() {
        String userToken = accessToken(register(
                restTemplate, randomPhone(), PASSWORD, "Matrix", "Moderator", null));
        String providerToken = accessToken(login(
                restTemplate, insertUserWithRole("PROVIDER"), PASSWORD));
        UUID targetId = UUID.randomUUID();

        for (String token : new String[]{userToken, providerToken}) {
            assertStatus("/api/v1/admin/users/" + targetId + "/block", HttpMethod.POST, token,
                    HttpStatus.FORBIDDEN);
            assertStatus("/api/v1/admin/users/" + targetId + "/unblock", HttpMethod.POST, token,
                    HttpStatus.FORBIDDEN);
            assertStatus("/api/v1/admin/livestock/" + targetId + "/approve", HttpMethod.POST, token,
                    HttpStatus.FORBIDDEN);
            assertStatus("/api/v1/admin/veterinarians/" + targetId + "/approve", HttpMethod.POST,
                    token, HttpStatus.FORBIDDEN);
            assertStatus("/api/v1/admin/pharmacies/" + targetId + "/approve", HttpMethod.POST,
                    token, HttpStatus.FORBIDDEN);
        }
    }

    private void assertStatus(String path, HttpMethod method, String token, HttpStatus expected) {
        HttpEntity<?> entity = token == null
                ? HttpEntity.EMPTY
                : new HttpEntity<>(bearer(token));
        ResponseEntity<String> response = restTemplate.exchange(path, method, entity, String.class);
        assertThat(response.getStatusCode())
                .as("%s %s", method, path)
                .isEqualTo(expected);
    }

    private String insertUserWithRole(String role) {
        String phone = randomPhone();
        UUID id = UUID.randomUUID();
        jdbcTemplate.update(
                """
                INSERT INTO users (id, phone_number, email, password_hash,
                                   first_name, last_name, account_status)
                VALUES (?::uuid, ?, NULL, ?, 'Matrix', 'Role', 'ACTIVE')
                """,
                id.toString(),
                phone,
                passwordEncoder.encode(PASSWORD));
        jdbcTemplate.update(
                """
                INSERT INTO user_roles (user_id, role_id)
                SELECT ?::uuid, id FROM roles WHERE name = ?
                """,
                id.toString(),
                role);
        return phone;
    }
}
