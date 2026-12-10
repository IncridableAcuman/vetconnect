package com.vetconnect.integration;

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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/**
 * Proves that the account moderation transaction rolls back when the audit
 * record cannot be written. The audit port is replaced with a mock so the
 * failure can be injected deterministically; all other collaborators are real.
 */
class AdminUserModerationAuditRollbackIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @Autowired private TestRestTemplate restTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;
    @MockitoBean private AdminAuditPort adminAuditPort;

    @Test
    void auditFailureRollsBackAccountAndTokenChanges() {
        String adminPhone = IdentityApiTestSupport.randomPhone();
        var adminRegistered = IdentityApiTestSupport.register(
                restTemplate, adminPhone, PASSWORD, "Rollback", "Admin", null);
        UUID adminId = IdentityApiTestSupport.userId(adminRegistered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = 'ADMIN'",
                adminId);
        String adminToken = IdentityApiTestSupport.accessToken(
                IdentityApiTestSupport.login(restTemplate, adminPhone, PASSWORD));

        String userPhone = IdentityApiTestSupport.randomPhone();
        var userRegistered = IdentityApiTestSupport.register(
                restTemplate, userPhone, PASSWORD, "Rollback", "User", null);
        UUID userId = IdentityApiTestSupport.userId(userRegistered);

        doThrow(new IllegalStateException("audit unavailable"))
                .when(adminAuditPort).record(any());

        restTemplate.exchange(
                "/api/v1/admin/users/" + userId + "/block",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", "rollback check"),
                        IdentityApiTestSupport.bearer(adminToken)),
                Map.class);

        assertThat(jdbcTemplate.queryForObject(
                "SELECT account_status FROM users WHERE id = ?", String.class, userId))
                .isEqualTo("ACTIVE");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT count(*) FROM refresh_tokens WHERE user_id = ? AND revoked_at IS NULL",
                Integer.class, userId)).isEqualTo(1);
    }
}
