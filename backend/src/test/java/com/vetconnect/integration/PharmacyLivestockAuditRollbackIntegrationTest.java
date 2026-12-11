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
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/**
 * M06.6 audit atomicity for the remaining moderation modules (spec §4H/§6.9):
 * when the audit write fails, the pharmacy/livestock status change rolls back
 * in the same transaction. Veterinary, provider-application and user
 * moderation rollbacks are covered by their dedicated existing suites; the
 * audit port is the external boundary stubbed here, everything else is real.
 */
class PharmacyLivestockAuditRollbackIntegrationTest extends AbstractPostgresIntegrationTest {

    private record Session(UUID userId, String phone, String accessToken, String refreshCookie) {
    }

    private static final String PASSWORD = "Password123";
    private static final String ADMIN_PASSWORD = "AdminPassword1";

    @Autowired private TestRestTemplate restTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;
    @MockitoBean private AdminAuditPort adminAuditPort;

    @Test
    void auditFailureRollsBackPharmacyApproval() {
        Session admin = registerWithRole("ADMIN", ADMIN_PASSWORD);
        Session provider = registerWithRole("PROVIDER", PASSWORD);
        UUID branchId = createBranch(provider);

        failAudits();
        ResponseEntity<String> response = postRaw(
                "/api/v1/admin/pharmacies/" + branchId + "/approve", admin);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(response.getBody()).contains("INTERNAL_SERVER_ERROR")
                .doesNotContain("stackTrace");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT approval_status FROM pharmacy_branches WHERE id = ?",
                String.class, branchId)).isEqualTo("PENDING");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT reviewed_by FROM pharmacy_branches WHERE id = ?",
                UUID.class, branchId)).isNull();
        assertThat(auditCount(branchId)).isZero();
    }

    @Test
    void auditFailureRollsBackPharmacyRejection() {
        Session admin = registerWithRole("ADMIN", ADMIN_PASSWORD);
        Session provider = registerWithRole("PROVIDER", PASSWORD);
        UUID branchId = createBranch(provider);

        failAudits();
        ResponseEntity<String> response = restTemplate.exchange(
                "/api/v1/admin/pharmacies/" + branchId + "/reject", HttpMethod.POST,
                new HttpEntity<>(body("reason", "License expired"),
                        bearer(admin.accessToken())), String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT approval_status FROM pharmacy_branches WHERE id = ?",
                String.class, branchId)).isEqualTo("PENDING");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT rejection_reason FROM pharmacy_branches WHERE id = ?",
                String.class, branchId)).isNull();
        assertThat(auditCount(branchId)).isZero();
    }

    @Test
    void auditFailureRollsBackLivestockApproval() {
        Session admin = registerWithRole("ADMIN", ADMIN_PASSWORD);
        Session owner = registerPlainUser();
        UUID listingId = createListing(owner);

        failAudits();
        ResponseEntity<String> response = postRaw(
                "/api/v1/admin/livestock/" + listingId + "/approve", admin);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(response.getBody()).contains("INTERNAL_SERVER_ERROR")
                .doesNotContain("stackTrace");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT moderation_status FROM livestock_listings WHERE id = ?",
                String.class, listingId)).isEqualTo("PENDING");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT reviewed_by FROM livestock_listings WHERE id = ?",
                UUID.class, listingId)).isNull();
        assertThat(auditCount(listingId)).isZero();
    }

    @Test
    void auditFailureRollsBackLivestockRejection() {
        Session admin = registerWithRole("ADMIN", ADMIN_PASSWORD);
        Session owner = registerPlainUser();
        UUID listingId = createListing(owner);

        failAudits();
        ResponseEntity<String> response = restTemplate.exchange(
                "/api/v1/admin/livestock/" + listingId + "/reject", HttpMethod.POST,
                new HttpEntity<>(body("reason", "Photos do not match the animal"),
                        bearer(admin.accessToken())), String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT moderation_status FROM livestock_listings WHERE id = ?",
                String.class, listingId)).isEqualTo("PENDING");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT rejection_reason FROM livestock_listings WHERE id = ?",
                String.class, listingId)).isNull();
        assertThat(auditCount(listingId)).isZero();
    }

    // ------------------------------------------------------------ helpers

    private static Map<String, Object> body(Object... entries) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i < entries.length; i += 2) {
            map.put((String) entries[i], entries[i + 1]);
        }
        return map;
    }

    private void failAudits() {
        doThrow(new IllegalStateException("audit unavailable"))
                .when(adminAuditPort).record(any());
    }

    private ResponseEntity<String> postRaw(String url, Session session) {
        return restTemplate.exchange(
                url, HttpMethod.POST,
                new HttpEntity<>(body(), bearer(session.accessToken())), String.class);
    }

    private Session registerPlainUser() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Rollback", "Owner", null);
        return new Session(userId(registered), phone, accessToken(registered), null);
    }

    private Session registerWithRole(String role, String password) {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, password, "Rollback", role, null);
        UUID id = userId(registered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?",
                id, role);
        return new Session(id, phone,
                accessToken(login(restTemplate, phone, password)), null);
    }

    private UUID createBranch(Session provider) {
        UUID regionId = firstRegion();
        UUID districtId = firstDistrict(regionId);
        ResponseEntity<Map> created = restTemplate.postForEntity(
                "/api/v1/provider/pharmacies",
                new HttpEntity<>(body(
                        "name", "Rollback Pharmacy " + UUID.randomUUID(),
                        "description", "Audit rollback branch",
                        "phone", "+998901112244",
                        "regionId", regionId.toString(),
                        "districtId", districtId.toString(),
                        "address", "2 Rollback street",
                        "workingHours", "08:00-20:00"),
                        bearer(provider.accessToken())),
                Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString(String.valueOf(data(created).get("id")));
    }

    private UUID createListing(Session owner) {
        UUID regionId = firstRegion();
        UUID districtId = firstDistrict(regionId);
        ResponseEntity<Map> created = restTemplate.postForEntity(
                "/api/v1/my/livestock",
                new HttpEntity<>(body(
                        "title", "Rollback listing " + UUID.randomUUID(),
                        "livestockType", "CATTLE",
                        "breed", "Holstein",
                        "ageInMonths", 24,
                        "quantity", 3,
                        "price", 1000000,
                        "currency", "UZS",
                        "description", "Audit rollback listing",
                        "regionId", regionId.toString(),
                        "districtId", districtId.toString(),
                        "address", "3 Rollback street",
                        "contactPhone", "+998901112255",
                        "gender", "FEMALE"),
                        bearer(owner.accessToken())),
                Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString(String.valueOf(data(created).get("id")));
    }

    private long auditCount(UUID targetId) {
        Long count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM moderation_actions WHERE target_id = ?",
                Long.class, targetId);
        return count == null ? 0L : count;
    }

    private UUID firstRegion() {
        return jdbcTemplate.queryForObject(
                "SELECT id FROM regions ORDER BY code LIMIT 1", UUID.class);
    }

    private UUID firstDistrict(UUID regionId) {
        return jdbcTemplate.queryForObject(
                "SELECT id FROM districts WHERE region_id = ? ORDER BY code LIMIT 1",
                UUID.class, regionId);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> data(ResponseEntity<Map> response) {
        return (Map<String, Object>) response.getBody().get("data");
    }
}
