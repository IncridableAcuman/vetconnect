package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static com.vetconnect.integration.IdentityApiTestSupport.userId;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;

import com.vetconnect.shared.audit.AdminAuditPort;
import com.vetconnect.veterinary.domain.ApprovalStatus;
import com.vetconnect.veterinary.domain.VeterinaryProfile;
import com.vetconnect.veterinary.domain.VeterinaryProfileDetails;
import com.vetconnect.veterinary.domain.VeterinaryProfileRepository;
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
 * M06.4 audit atomicity: a failing audit record must roll back the moderation
 * status change in the owning domain transaction.
 */
class UnifiedModerationAuditRollbackIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";
    private static final String ADMIN_PASSWORD = "AdminPassword1";

    @Autowired private TestRestTemplate restTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private VeterinaryProfileRepository veterinaryProfileRepository;
    @MockitoBean private AdminAuditPort adminAuditPort;

    @Test
    void auditFailureRollsBackVeterinaryApproval() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Audit", "Owner", null);
        UUID ownerId = userId(registered);

        UUID adminId = UUID.randomUUID();
        String adminPhone = randomPhone();
        jdbcTemplate.update(
                """
                INSERT INTO users (id, phone_number, email, password_hash,
                                   first_name, last_name, account_status)
                VALUES (?, ?, NULL, ?, 'Audit', 'Admin', 'ACTIVE')
                """,
                adminId, adminPhone, passwordEncoder.encode(ADMIN_PASSWORD));
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = 'ADMIN'",
                adminId);
        String adminToken = accessToken(login(restTemplate, adminPhone, ADMIN_PASSWORD));

        UUID regionId = jdbcTemplate.queryForObject(
                "SELECT id FROM regions ORDER BY code LIMIT 1", UUID.class);
        UUID districtId = jdbcTemplate.queryForObject(
                "SELECT id FROM districts WHERE region_id = ? ORDER BY code LIMIT 1",
                UUID.class, regionId);

        VeterinaryProfile profile = veterinaryProfileRepository.save(
                VeterinaryProfile.create(ownerId, new VeterinaryProfileDetails(
                        "Audit", "Owner", "Dr. vet. med.", "Cattle", 5,
                        "Institute", "Audit rollback", "+998901112244",
                        regionId, districtId, "1 Main street")));

        doThrow(new IllegalStateException("audit unavailable"))
                .when(adminAuditPort).record(any());

        restTemplate.exchange(
                "/api/v1/admin/veterinarians/" + profile.getId() + "/approve",
                HttpMethod.POST,
                new HttpEntity<>(bearer(adminToken)),
                Map.class);

        assertThat(veterinaryProfileRepository.findActiveById(profile.getId())
                .orElseThrow()
                .getApprovalStatus())
                .isEqualTo(ApprovalStatus.PENDING);
    }
}
