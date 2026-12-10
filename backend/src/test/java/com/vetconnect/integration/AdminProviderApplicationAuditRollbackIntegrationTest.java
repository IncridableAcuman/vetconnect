package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.data;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static com.vetconnect.integration.IdentityApiTestSupport.userId;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;

import com.vetconnect.shared.audit.AdminAuditPort;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/**
 * Proves the provider-application review transaction rolls back when the audit
 * record cannot be written: neither the status change nor the PROVIDER role
 * grant may persist.
 */
class AdminProviderApplicationAuditRollbackIntegrationTest
        extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";
    private static final String ADMIN_PASSWORD = "AdminPassword1";

    @Autowired private TestRestTemplate restTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private PasswordEncoder passwordEncoder;
    @MockitoBean private AdminAuditPort adminAuditPort;

    @Test
    void auditFailureRollsBackStatusAndRoleGrant() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Rollback", "Applicant", null);
        UUID applicantId = userId(registered);
        String applicantToken = accessToken(registered);

        ResponseEntity<Map> submitted = restTemplate.exchange(
                "/api/v1/users/me/provider-applications",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("applicationNote", "rollback"), bearer(applicantToken)),
                Map.class);
        UUID applicationId = UUID.fromString((String) data(submitted).get("id"));

        String adminPhone = randomPhone();
        UUID adminId = UUID.randomUUID();
        jdbcTemplate.update(
                """
                INSERT INTO users (id, phone_number, email, password_hash,
                                   first_name, last_name, account_status)
                VALUES (?, ?, NULL, ?, 'Rollback', 'Admin', 'ACTIVE')
                """,
                adminId, adminPhone, passwordEncoder.encode(ADMIN_PASSWORD));
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = 'ADMIN'",
                adminId);
        String adminToken = accessToken(login(restTemplate, adminPhone, ADMIN_PASSWORD));

        doThrow(new IllegalStateException("audit unavailable"))
                .when(adminAuditPort).record(any());

        restTemplate.exchange(
                "/api/v1/admin/identity/provider-applications/" + applicationId + "/approve",
                HttpMethod.POST,
                new HttpEntity<>(bearer(adminToken)),
                Map.class);

        assertThat(jdbcTemplate.queryForObject(
                "SELECT status FROM provider_applications WHERE id = ?",
                String.class, applicationId)).isEqualTo("PENDING");
        assertThat(jdbcTemplate.queryForObject(
                """
                SELECT count(*) FROM user_roles ur
                JOIN roles r ON r.id = ur.role_id
                WHERE ur.user_id = ? AND r.name = 'PROVIDER'
                """, Integer.class, applicantId)).isZero();
    }
}
