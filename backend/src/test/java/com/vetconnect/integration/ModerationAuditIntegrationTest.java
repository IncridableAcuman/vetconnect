package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditEvent;
import com.vetconnect.shared.audit.AdminAuditPort;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * M06.0 audit integration: append-only persistence, transaction semantics,
 * metadata JSONB, trigger protection and FK behavior on PostgreSQL 16.
 */
class ModerationAuditIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @Autowired private AdminAuditPort adminAuditPort;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private TestRestTemplate restTemplate;
    @Autowired private PlatformTransactionManager transactionManager;

    @Test
    void providerApplicationApprovalAuditsAuthenticatedPrincipal() {
        String ownerPhone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> owner = IdentityApiTestSupport.register(
                restTemplate, ownerPhone, PASSWORD, "Pilot", "Owner", null);
        String ownerToken = IdentityApiTestSupport.accessToken(owner);

        ResponseEntity<Map> application = restTemplate.exchange(
                "/api/v1/users/me/provider-applications",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("applicationNote", "pilot audit"), IdentityApiTestSupport.bearer(ownerToken)),
                Map.class);
        assertThat(application.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        UUID applicationId = UUID.fromString((String) IdentityApiTestSupport.data(application).get("id"));

        Auth admin = admin();

        ResponseEntity<Map> approved = restTemplate.exchange(
                "/api/v1/admin/identity/provider-applications/" + applicationId + "/approve",
                HttpMethod.POST,
                new HttpEntity<>(IdentityApiTestSupport.bearer(admin.token())),
                Map.class);
        assertThat(approved.getStatusCode()).isEqualTo(HttpStatus.OK);

        Map<String, Object> row = jdbcTemplate.queryForMap(
                """
                SELECT moderator_id, target_type, action_type, reason, metadata::text AS metadata
                FROM moderation_actions WHERE target_id = ?
                """, applicationId);
        assertThat(row.get("moderator_id")).isEqualTo(admin.userId());
        assertThat(row.get("target_type")).isEqualTo("PROVIDER_APPLICATION");
        assertThat(row.get("action_type")).isEqualTo("APPROVE");
        assertThat(row.get("reason")).isNull();
        assertThat((String) row.get("metadata"))
                .contains("previousStatus").contains("PENDING")
                .contains("newStatus").contains("APPROVED");
    }

    @Test
    void providerApplicationRejectionAuditsReason() {
        String ownerPhone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> owner = IdentityApiTestSupport.register(
                restTemplate, ownerPhone, PASSWORD, "Pilot", "Rejected", null);
        String ownerToken = IdentityApiTestSupport.accessToken(owner);
        ResponseEntity<Map> application = restTemplate.exchange(
                "/api/v1/users/me/provider-applications",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("applicationNote", "pilot reject"), IdentityApiTestSupport.bearer(ownerToken)),
                Map.class);
        UUID applicationId = UUID.fromString((String) IdentityApiTestSupport.data(application).get("id"));

        Auth admin = admin();
        ResponseEntity<Map> rejected = restTemplate.exchange(
                "/api/v1/admin/identity/provider-applications/" + applicationId + "/reject",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", "not enough detail"), IdentityApiTestSupport.bearer(admin.token())),
                Map.class);
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.OK);

        Map<String, Object> row = jdbcTemplate.queryForMap(
                "SELECT action_type, reason FROM moderation_actions WHERE target_id = ?", applicationId);
        assertThat(row.get("action_type")).isEqualTo("REJECT");
        assertThat(row.get("reason")).isEqualTo("not enough detail");
    }

    @Test
    void auditRecordRequiresAnActiveTransaction() {
        AdminAuditEvent event = event(insertUser(), UUID.randomUUID());

        assertThatThrownBy(() -> adminAuditPort.record(event))
                .isInstanceOf(IllegalTransactionStateException.class);
    }

    @Test
    void auditCommitsAndRollsBackWithCallerTransaction() {
        UUID actor = insertUser();
        UUID committedTarget = UUID.randomUUID();
        UUID rolledBackTarget = UUID.randomUUID();
        TransactionTemplate transactions = new TransactionTemplate(transactionManager);

        transactions.executeWithoutResult(status ->
                adminAuditPort.record(event(actor, committedTarget)));
        assertThat(countByTarget(committedTarget)).isEqualTo(1);

        transactions.executeWithoutResult(status -> {
            adminAuditPort.record(event(actor, rolledBackTarget));
            status.setRollbackOnly();
        });
        assertThat(countByTarget(rolledBackTarget)).isZero();
    }

    @Test
    void databaseTriggerRejectsUpdateAndDelete() {
        UUID actor = insertUser();
        UUID target = UUID.randomUUID();
        new TransactionTemplate(transactionManager)
                .executeWithoutResult(status -> adminAuditPort.record(event(actor, target)));
        UUID auditId = jdbcTemplate.queryForObject(
                "SELECT id FROM moderation_actions WHERE target_id = ?", UUID.class, target);

        assertThatThrownBy(() -> jdbcTemplate.update(
                "UPDATE moderation_actions SET reason = 'tampered' WHERE id = ?", auditId))
                .isInstanceOf(DataAccessException.class)
                .hasMessageContaining("append-only");

        assertThatThrownBy(() -> jdbcTemplate.update(
                "DELETE FROM moderation_actions WHERE id = ?", auditId))
                .isInstanceOf(DataAccessException.class)
                .hasMessageContaining("append-only");

        assertThat(jdbcTemplate.queryForObject(
                "SELECT count(*) FROM moderation_actions WHERE id = ?", Integer.class, auditId))
                .isEqualTo(1);
    }

    @Test
    void moderatorForeignKeyBlocksDeletionWhileTargetIsPolymorphic() {
        UUID actor = insertUser();
        UUID unknownTarget = UUID.randomUUID();

        // No FK on target_id: an audit row may reference a non-existent/deleted target.
        new TransactionTemplate(transactionManager)
                .executeWithoutResult(status -> adminAuditPort.record(event(actor, unknownTarget)));

        assertThatThrownBy(() -> jdbcTemplate.update("DELETE FROM users WHERE id = ?", actor))
                .isInstanceOf(DataAccessException.class);

        assertThat(jdbcTemplate.queryForObject(
                "SELECT count(*) FROM moderation_actions WHERE target_id = ?", Integer.class, unknownTarget))
                .isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT count(*) FROM users WHERE id = ?", Integer.class, actor))
                .isEqualTo(1);
    }

    private AdminAuditEvent event(UUID actor, UUID target) {
        return new AdminAuditEvent(
                actor, AdminAuditTargetType.USER, target, AdminAuditAction.APPROVE, null,
                Map.of("newStatus", "APPROVED"));
    }

    private int countByTarget(UUID target) {
        return jdbcTemplate.queryForObject(
                "SELECT count(*) FROM moderation_actions WHERE target_id = ?", Integer.class, target);
    }

    /** Minimal persisted user with no other child rows, so the audit FK is isolated. */
    private UUID insertUser() {
        UUID id = UUID.randomUUID();
        String phone = "+9989" + ThreadLocalRandom.current().nextLong(10_000_000L, 99_999_999L);
        jdbcTemplate.update(
                """
                INSERT INTO users (id, phone_number, password_hash, first_name, last_name,
                                   account_status, created_at, updated_at)
                VALUES (?, ?, ?, 'Audit', 'Actor', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                """,
                id, phone, "$2a$12$abcdefghijklmnopqrstuvwxyz012345678901234567890123456789");
        return id;
    }

    private record Auth(UUID userId, String token) { }

    private Auth admin() {
        String phone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, "Audit", "Admin", null);
        UUID userId = IdentityApiTestSupport.userId(registered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = 'ADMIN'",
                userId);
        ResponseEntity<Map> login = IdentityApiTestSupport.login(restTemplate, phone, PASSWORD);
        return new Auth(userId, IdentityApiTestSupport.accessToken(login));
    }
}
