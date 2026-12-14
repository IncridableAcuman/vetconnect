package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static com.vetconnect.integration.IdentityApiTestSupport.userId;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * M06.6 unified-moderation audit E2E (spec §4H/§6.8): every admin approve/reject
 * over real HTTP writes exactly one moderation_actions row with actor, previous
 * and new status; failed or repeated transitions write none. Also covers domain
 * self-review for veterinary/pharmacy (ADMIN owner cannot review own content).
 */
class CrossModuleModerationAuditE2ETest extends AbstractPostgresIntegrationTest {

    private record Session(UUID userId, String phone, String accessToken, String refreshCookie) {
    }

    private static final String PASSWORD = "Password123";
    private static final String ADMIN_PASSWORD = "AdminPassword1";

    @Autowired private TestRestTemplate restTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void veterinaryApprovalAndRejectionAuditExactlyOnce() {
        Session admin = registerWithRole("ADMIN", ADMIN_PASSWORD);
        Session provider = registerWithRole("PROVIDER", PASSWORD);
        UUID profileId = createVetProfile(provider);

        // Failed action (blank reason) creates no audit row and changes nothing.
        ResponseEntity<Map> blankReject = post(
                "/api/v1/admin/veterinarians/" + profileId + "/reject",
                admin, Map.of("reason", " "));
        assertThat(blankReject.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(auditCount(profileId)).isZero();

        ResponseEntity<Map> approved = post(
                "/api/v1/admin/veterinarians/" + profileId + "/approve", admin, Map.of());
        assertThat(approved.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(approved).get("approvalStatus")).isEqualTo("APPROVED");
        assertThat(auditCount(profileId)).isEqualTo(1);
        Map<String, Object> approveRow = auditRows(profileId).get(0);
        assertThat(approveRow.get("moderator_id")).isEqualTo(admin.userId());
        assertThat(approveRow.get("target_type")).isEqualTo("VETERINARIAN_PROFILE");
        assertThat(approveRow.get("action_type")).isEqualTo("APPROVE");
        assertThat(String.valueOf(approveRow.get("metadata")))
                .contains("PENDING").contains("APPROVED");

        // Repeated approval is an invalid transition and adds no audit row.
        ResponseEntity<Map> repeated = post(
                "/api/v1/admin/veterinarians/" + profileId + "/approve", admin, Map.of());
        assertThat(repeated.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
        assertThat(codeOf(repeated)).isEqualTo("INVALID_STATE_TRANSITION");
        assertThat(auditCount(profileId)).isEqualTo(1);

        ResponseEntity<Map> rejected = post(
                "/api/v1/admin/veterinarians/" + profileId + "/reject",
                admin, Map.of("reason", "License could not be verified"));
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(rejected).get("approvalStatus")).isEqualTo("REJECTED");
        assertThat(auditCount(profileId)).isEqualTo(2);
        Map<String, Object> rejectRow = auditRows(profileId).get(1);
        assertThat(rejectRow.get("action_type")).isEqualTo("REJECT");
        assertThat(rejectRow.get("reason")).isEqualTo("License could not be verified");
        assertThat(String.valueOf(rejectRow.get("metadata")))
                .contains("APPROVED").contains("REJECTED");

        // A rejected profile cannot be approved afterwards.
        ResponseEntity<Map> approveAfterReject = post(
                "/api/v1/admin/veterinarians/" + profileId + "/approve", admin, Map.of());
        assertThat(approveAfterReject.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
        assertThat(auditCount(profileId)).isEqualTo(2);
    }

    @Test
    void pharmacyApprovalAndRejectionAuditExactlyOnce() {
        Session admin = registerWithRole("ADMIN", ADMIN_PASSWORD);
        Session provider = registerWithRole("PROVIDER", PASSWORD);
        UUID branchId = createBranch(provider, "Audit Pharmacy " + UUID.randomUUID());

        ResponseEntity<Map> blankReject = post(
                "/api/v1/admin/pharmacies/" + branchId + "/reject",
                admin, Map.of("reason", " "));
        assertThat(blankReject.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(auditCount(branchId)).isZero();

        ResponseEntity<Map> approved = post(
                "/api/v1/admin/pharmacies/" + branchId + "/approve", admin, Map.of());
        assertThat(approved.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(approved).get("approvalStatus")).isEqualTo("APPROVED");
        assertThat(auditCount(branchId)).isEqualTo(1);
        Map<String, Object> approveRow = auditRows(branchId).get(0);
        assertThat(approveRow.get("moderator_id")).isEqualTo(admin.userId());
        assertThat(approveRow.get("target_type")).isEqualTo("PHARMACY_PROFILE");
        assertThat(approveRow.get("action_type")).isEqualTo("APPROVE");

        ResponseEntity<Map> repeated = post(
                "/api/v1/admin/pharmacies/" + branchId + "/approve", admin, Map.of());
        assertThat(repeated.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
        assertThat(codeOf(repeated)).isEqualTo("INVALID_STATE_TRANSITION");
        assertThat(auditCount(branchId)).isEqualTo(1);

        ResponseEntity<Map> rejected = post(
                "/api/v1/admin/pharmacies/" + branchId + "/reject",
                admin, Map.of("reason", "Premises license expired"));
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(auditCount(branchId)).isEqualTo(2);
        Map<String, Object> rejectRow = auditRows(branchId).get(1);
        assertThat(rejectRow.get("action_type")).isEqualTo("REJECT");
        assertThat(rejectRow.get("reason")).isEqualTo("Premises license expired");

        ResponseEntity<Map> approveAfterReject = post(
                "/api/v1/admin/pharmacies/" + branchId + "/approve", admin, Map.of());
        assertThat(approveAfterReject.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
        assertThat(auditCount(branchId)).isEqualTo(2);
    }

    @Test
    void livestockApprovalAndRejectionAuditExactlyOnce() {
        Session admin = registerWithRole("ADMIN", ADMIN_PASSWORD);
        Session owner = registerPlainUser();
        UUID listingId = createListing(owner, "Audit listing " + UUID.randomUUID());

        ResponseEntity<Map> blankReject = post(
                "/api/v1/admin/livestock/" + listingId + "/reject",
                admin, Map.of("reason", " "));
        assertThat(blankReject.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(auditCount(listingId)).isZero();

        ResponseEntity<Map> approved = post(
                "/api/v1/admin/livestock/" + listingId + "/approve", admin, Map.of());
        assertThat(approved.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(approved).get("moderationStatus")).isEqualTo("APPROVED");
        assertThat(auditCount(listingId)).isEqualTo(1);
        Map<String, Object> approveRow = auditRows(listingId).get(0);
        assertThat(approveRow.get("moderator_id")).isEqualTo(admin.userId());
        assertThat(approveRow.get("target_type")).isEqualTo("LIVESTOCK_LISTING");
        assertThat(approveRow.get("action_type")).isEqualTo("APPROVE");
        assertThat(String.valueOf(approveRow.get("metadata")))
                .contains("PENDING").contains("APPROVED");

        ResponseEntity<Map> repeated = post(
                "/api/v1/admin/livestock/" + listingId + "/approve", admin, Map.of());
        assertThat(repeated.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
        assertThat(auditCount(listingId)).isEqualTo(1);

        ResponseEntity<Map> rejected = post(
                "/api/v1/admin/livestock/" + listingId + "/reject",
                admin, Map.of("reason", "Photos do not match the animal"));
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(auditCount(listingId)).isEqualTo(2);
        Map<String, Object> rejectRow = auditRows(listingId).get(1);
        assertThat(rejectRow.get("action_type")).isEqualTo("REJECT");
        assertThat(rejectRow.get("reason")).isEqualTo("Photos do not match the animal");

        ResponseEntity<Map> approveAfterReject = post(
                "/api/v1/admin/livestock/" + listingId + "/approve", admin, Map.of());
        assertThat(approveAfterReject.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
        assertThat(auditCount(listingId)).isEqualTo(2);
    }

    @Test
    void adminCannotSelfReviewOwnVeterinaryProfileOrPharmacyBranch() {
        // One principal holding USER+PROVIDER+ADMIN: the URL/method guards pass,
        // so only the domain self-review rule can (and must) reject the review.
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Self", "Reviewer", null);
        UUID userId = userId(registered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = 'PROVIDER'",
                userId);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = 'ADMIN'",
                userId);
        Session self = new Session(
                userId, phone, accessToken(login(restTemplate, phone, PASSWORD)), null);

        UUID profileId = createVetProfile(self);
        ResponseEntity<Map> vetApprove = post(
                "/api/v1/admin/veterinarians/" + profileId + "/approve", self, Map.of());
        assertThat(vetApprove.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(codeOf(vetApprove)).isEqualTo("FORBIDDEN");
        assertThat(auditCount(profileId)).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT approval_status FROM veterinarian_profiles WHERE id = ?",
                String.class, profileId)).isEqualTo("PENDING");

        UUID branchId = createBranch(self, "Self-review Pharmacy " + UUID.randomUUID());
        ResponseEntity<Map> branchApprove = post(
                "/api/v1/admin/pharmacies/" + branchId + "/approve", self, Map.of());
        assertThat(branchApprove.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        ResponseEntity<Map> branchReject = post(
                "/api/v1/admin/pharmacies/" + branchId + "/reject",
                self, Map.of("reason", "Self rejection attempt"));
        assertThat(branchReject.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(auditCount(branchId)).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT approval_status FROM pharmacy_branches WHERE id = ?",
                String.class, branchId)).isEqualTo("PENDING");
    }

    // ------------------------------------------------------------ helpers

    private static String codeOf(ResponseEntity<Map> response) {
        if (response.getBody() == null) {
            return null;
        }
        Object error = response.getBody().get("error");
        return error instanceof Map<?, ?> map ? String.valueOf(map.get("code")) : null;
    }

    private static Map<String, Object> body(Object... entries) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i < entries.length; i += 2) {
            map.put((String) entries[i], entries[i + 1]);
        }
        return map;
    }

    private Session registerPlainUser() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Audit", "Owner", null);
        return new Session(userId(registered), phone, accessToken(registered), null);
    }

    private Session registerWithRole(String role, String password) {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, password, "Audit", role, null);
        UUID id = userId(registered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?",
                id, role);
        return new Session(id, phone, accessToken(login(restTemplate, phone, password)), null);
    }

    private UUID createVetProfile(Session provider) {
        UUID regionId = jdbcTemplate.queryForObject(
                "SELECT id FROM regions ORDER BY code LIMIT 1", UUID.class);
        UUID districtId = jdbcTemplate.queryForObject(
                "SELECT id FROM districts WHERE region_id = ? ORDER BY code LIMIT 1",
                UUID.class, regionId);
        ResponseEntity<Map> created = restTemplate.postForEntity(
                "/api/v1/provider/veterinary-profile",
                new HttpEntity<>(body(
                        "firstName", "Audit",
                        "lastName", "Doctor",
                        "professionalTitle", "Dr. vet. med.",
                        "specialization", "Cattle",
                        "experienceYears", 7,
                        "education", "Veterinary institute",
                        "description", "Audit workflow profile",
                        "phone", "+998901112233",
                        "regionId", regionId.toString(),
                        "districtId", districtId.toString(),
                        "address", "1 Audit street"),
                        bearer(provider.accessToken())),
                Map.class);
        assertThat(created.getStatusCode())
                .as("create vet profile body: %s", created.getBody())
                .isEqualTo(HttpStatus.CREATED);
        return UUID.fromString(String.valueOf(data(created).get("id")));
    }

    private UUID createBranch(Session provider, String name) {
        UUID regionId = jdbcTemplate.queryForObject(
                "SELECT id FROM regions ORDER BY code LIMIT 1", UUID.class);
        UUID districtId = jdbcTemplate.queryForObject(
                "SELECT id FROM districts WHERE region_id = ? ORDER BY code LIMIT 1",
                UUID.class, regionId);
        ResponseEntity<Map> created = restTemplate.postForEntity(
                "/api/v1/provider/pharmacies",
                new HttpEntity<>(body(
                        "name", name,
                        "description", "Audit pharmacy branch",
                        "phone", "+998901112244",
                        "regionId", regionId.toString(),
                        "districtId", districtId.toString(),
                        "address", "2 Audit street",
                        "workingHours", "08:00-20:00"),
                        bearer(provider.accessToken())),
                Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString(String.valueOf(data(created).get("id")));
    }

    private UUID createListing(Session owner, String title) {
        UUID regionId = jdbcTemplate.queryForObject(
                "SELECT id FROM regions ORDER BY code LIMIT 1", UUID.class);
        UUID districtId = jdbcTemplate.queryForObject(
                "SELECT id FROM districts WHERE region_id = ? ORDER BY code LIMIT 1",
                UUID.class, regionId);
        ResponseEntity<Map> created = restTemplate.postForEntity(
                "/api/v1/my/livestock",
                new HttpEntity<>(body(
                        "title", title,
                        "livestockType", "CATTLE",
                        "breed", "Holstein",
                        "ageInMonths", 24,
                        "quantity", 3,
                        "price", 1000000,
                        "currency", "UZS",
                        "description", "Audit listing",
                        "regionId", regionId.toString(),
                        "districtId", districtId.toString(),
                        "address", "3 Audit street",
                        "contactPhone", "+998901112255",
                        "gender", "FEMALE"),
                        bearer(owner.accessToken())),
                Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString(String.valueOf(data(created).get("id")));
    }

    private ResponseEntity<Map> post(String url, Session session, Map<String, Object> body) {
        return restTemplate.exchange(
                url, HttpMethod.POST,
                new HttpEntity<>(body, bearer(session.accessToken())), Map.class);
    }

    private long auditCount(UUID targetId) {
        Long count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM moderation_actions WHERE target_id = ?",
                Long.class, targetId);
        return count == null ? 0L : count;
    }

    private List<Map<String, Object>> auditRows(UUID targetId) {
        return jdbcTemplate.queryForList(
                "SELECT moderator_id, target_type, action_type, reason, metadata::text AS metadata "
                        + "FROM moderation_actions WHERE target_id = ? ORDER BY created_at, id",
                targetId);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> data(ResponseEntity<Map> response) {
        return (Map<String, Object>) response.getBody().get("data");
    }
}
