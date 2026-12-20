package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * End-to-end integration tests for R3 Provider Content Lifecycle:
 * pharmacy branches and veterinarian profiles (activation, deactivation,
 * soft deletion, restoration, public visibility, ownership/IDOR, moderation
 * preservation, auditability, and independence from user account blocking).
 */
class ProviderContentLifecycleIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @Autowired
    private ApiTestClient restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    // ---------------- Pharmacy Branch Lifecycle ----------------

    @Test
    void adminDeactivatesAndReactivatesApprovedBranchAndPublicVisibilityTracksState() {
        Auth admin = register("ADMIN");
        Auth provider = register("PROVIDER");
        String branchId = createBranch(provider, validBranchBody("Lifecycle Dorixona"));

        approveBranch(admin, branchId);
        assertThat(publicBranchVisible(branchId)).isTrue();

        // 1. Admin can deactivate an approved branch -> excluded from public, keeps APPROVED, user stays ACTIVE
        ResponseEntity<Map> deactivated = post(
                "/api/v1/admin/pharmacies/" + branchId + "/deactivate", admin.token);
        assertThat(deactivated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(deactivated)).containsEntry("active", false);
        assertThat(data(deactivated)).containsEntry("approvalStatus", "APPROVED");
        assertThat(publicBranchVisible(branchId)).isFalse();
        assertThat(userAccountStatus(provider.userId)).isEqualTo("ACTIVE");

        // Admin can filter inactive branches
        ResponseEntity<Map> inactiveList = get(
                "/api/v1/admin/pharmacies?status=ALL&active=false", admin.token);
        assertThat(extractIds(itemsOf(inactiveList))).contains(branchId);

        // 2. Admin can activate an inactive branch -> visible publicly again
        ResponseEntity<Map> activated = post(
                "/api/v1/admin/pharmacies/" + branchId + "/activate", admin.token);
        assertThat(activated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(activated)).containsEntry("active", true);
        assertThat(data(activated)).containsEntry("approvalStatus", "APPROVED");
        assertThat(publicBranchVisible(branchId)).isTrue();

        // Audit actions recorded with the acting admin and the branch as target
        assertThat(auditCount(branchId, "DEACTIVATE")).isEqualTo(1);
        assertThat(auditCount(branchId, "ACTIVATE")).isEqualTo(1);
        Map<String, Object> deactivateAudit = auditRow(branchId, "DEACTIVATE");
        assertThat(deactivateAudit.get("moderator_id")).isEqualTo(admin.userId);
        assertThat(deactivateAudit.get("target_type")).isEqualTo("PHARMACY_PROFILE");
        assertThat(deactivateAudit.get("target_id")).isEqualTo(UUID.fromString(branchId));
        assertThat(deactivateAudit.get("new_status")).isEqualTo("INACTIVE");

        // R4 notification integration: the provider is notified by the real lifecycle event
        assertThat(notificationCount(provider.userId, "PHARMACY_DEACTIVATED")).isEqualTo(1);
        assertThat(notificationCount(provider.userId, "PHARMACY_ACTIVATED")).isEqualTo(1);

        // Restore is only allowed for deleted content
        assertThat(post("/api/v1/admin/pharmacies/" + branchId + "/restore", admin.token)
                .getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
    }

    @Test
    void adminSoftDeletesAndRestoresBranchAndDeletedContentCannotBeUpdated() {
        Auth admin = register("ADMIN");
        Auth provider = register("PROVIDER");
        String branchId = createBranch(provider, validBranchBody("SoftDelete Dorixona"));
        approveBranch(admin, branchId);
        assertThat(publicBranchVisible(branchId)).isTrue();

        // 3. Admin can soft-delete a branch
        ResponseEntity<Void> deleted = delete("/api/v1/admin/pharmacies/" + branchId, admin.token);
        assertThat(deleted.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        // 4. Deleted branch is excluded from public results & provider list
        assertThat(publicBranchVisible(branchId)).isFalse();
        ResponseEntity<Map> providerGet = get("/api/v1/provider/pharmacies/" + branchId, provider.token);
        assertThat(providerGet.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // 15. Deleted content cannot be modified through normal update endpoints
        ResponseEntity<Map> providerUpdate = put(
                "/api/v1/provider/pharmacies/" + branchId,
                validBranchBody("Updated Name"),
                provider.token
        );
        assertThat(providerUpdate.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // Repeated delete returns 404 safely
        ResponseEntity<Void> deletedAgain = delete("/api/v1/admin/pharmacies/" + branchId, admin.token);
        assertThat(deletedAgain.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // Deleted branch appears in admin deleted=true filter
        ResponseEntity<Map> deletedQueue = get(
                "/api/v1/admin/pharmacies?status=ALL&deleted=true", admin.token);
        assertThat(extractIds(itemsOf(deletedQueue))).contains(branchId);

        // 5. Admin can restore a soft-deleted branch
        ResponseEntity<Map> restored = post(
                "/api/v1/admin/pharmacies/" + branchId + "/restore", admin.token);
        assertThat(restored.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(restored).get("deletedAt")).isNull();
        assertThat(data(restored)).containsEntry("approvalStatus", "APPROVED");
        assertThat(publicBranchVisible(branchId)).isTrue();
        assertThat(userAccountStatus(provider.userId)).isEqualTo("ACTIVE");

        assertThat(auditCount(branchId, "SOFT_DELETE")).isEqualTo(1);
        assertThat(auditCount(branchId, "RESTORE")).isEqualTo(1);
        assertThat(notificationCount(provider.userId, "PHARMACY_DELETED")).isEqualTo(1);
        assertThat(notificationCount(provider.userId, "PHARMACY_RESTORED")).isEqualTo(1);
    }

    @Test
    void providerManagesOwnBranchLifecycleAndCannotTouchOthersOrModeration() {
        Auth admin = register("ADMIN");
        Auth providerA = register("PROVIDER");
        Auth providerB = register("PROVIDER");
        String branchId = createBranch(providerA, validBranchBody("Owner Dorixona"));
        approveBranch(admin, branchId);

        // 6. Provider can deactivate and activate own branch
        ResponseEntity<Map> deact = post(
                "/api/v1/provider/pharmacies/" + branchId + "/deactivate", providerA.token);
        assertThat(deact.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(deact)).containsEntry("active", false);
        assertThat(publicBranchVisible(branchId)).isFalse();

        ResponseEntity<Map> act = post(
                "/api/v1/provider/pharmacies/" + branchId + "/activate", providerA.token);
        assertThat(act.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(act)).containsEntry("active", true);
        assertThat(publicBranchVisible(branchId)).isTrue();

        // 7. Provider cannot modify another provider's branch
        assertThat(post("/api/v1/provider/pharmacies/" + branchId + "/deactivate", providerB.token)
                .getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(post("/api/v1/provider/pharmacies/" + branchId + "/activate", providerB.token)
                .getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(delete("/api/v1/provider/pharmacies/" + branchId, providerB.token)
                .getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // 8. Provider cannot change moderation status or call admin endpoints
        assertThat(post("/api/v1/admin/pharmacies/" + branchId + "/approve", providerA.token)
                .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(post("/api/v1/admin/pharmacies/" + branchId + "/restore", providerA.token)
                .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Provider can soft-delete own branch
        assertThat(delete("/api/v1/provider/pharmacies/" + branchId, providerA.token)
                .getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(publicBranchVisible(branchId)).isFalse();
    }

    @Test
    void branchLifecycleDoesNotAffectAnotherBranch() {
        Auth admin = register("ADMIN");
        Auth provider = register("PROVIDER");
        String first = createBranch(provider, validBranchBody("Birinchi dorixona"));
        String second = createBranch(provider, validBranchBody("Ikkinchi dorixona"));
        approveBranch(admin, first);
        approveBranch(admin, second);
        assertThat(publicBranchVisible(first)).isTrue();
        assertThat(publicBranchVisible(second)).isTrue();

        assertThat(post("/api/v1/admin/pharmacies/" + first + "/deactivate", admin.token)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(publicBranchVisible(first)).isFalse();
        assertThat(publicBranchVisible(second)).isTrue();

        assertThat(delete("/api/v1/admin/pharmacies/" + first, admin.token)
                .getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(publicBranchVisible(second)).isTrue();

        assertThat(post("/api/v1/admin/pharmacies/" + first + "/restore", admin.token)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        // Restore clears the deletion marker but preserves the operational state.
        assertThat(publicBranchVisible(first)).isFalse();
        assertThat(publicBranchVisible(second)).isTrue();

        assertThat(post("/api/v1/admin/pharmacies/" + first + "/activate", admin.token)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(publicBranchVisible(first)).isTrue();
        assertThat(publicBranchVisible(second)).isTrue();
    }

    // ---------------- Veterinarian Profile Lifecycle ----------------

    @Test
    void adminDeactivatesApprovedVetPreservingApprovalAndReactivatingPendingDoesNotApprove() {
        Auth admin = register("ADMIN");
        Auth vet1 = register("PROVIDER");
        Auth vet2 = register("PROVIDER");

        String approvedId = createVetProfile(vet1, validVetBody("Approved", "Vet"));
        approveVet(admin, approvedId);
        assertThat(publicVetVisible(approvedId)).isTrue();

        // 9 & 10. Admin deactivates approved vet -> APPROVED status preserved, excluded from public, account ACTIVE
        ResponseEntity<Map> deactivated = post(
                "/api/v1/admin/veterinarians/" + approvedId + "/deactivate", admin.token);
        assertThat(deactivated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(deactivated)).containsEntry("active", false);
        assertThat(data(deactivated)).containsEntry("approvalStatus", "APPROVED");
        // 12. Inactive veterinarian is excluded from public results
        assertThat(publicVetVisible(approvedId)).isFalse();
        assertThat(userAccountStatus(vet1.userId)).isEqualTo("ACTIVE");
        assertThat(notificationCount(vet1.userId, "VETERINARY_DEACTIVATED")).isEqualTo(1);

        // Reactivating approved vet restores public visibility
        ResponseEntity<Map> reactivated = post(
                "/api/v1/admin/veterinarians/" + approvedId + "/activate", admin.token);
        assertThat(reactivated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(reactivated)).containsEntry("active", true);
        assertThat(data(reactivated)).containsEntry("approvalStatus", "APPROVED");
        assertThat(publicVetVisible(approvedId)).isTrue();
        assertThat(notificationCount(vet1.userId, "VETERINARY_ACTIVATED")).isEqualTo(1);

        // 11. Reactivating a PENDING profile must NOT silently approve it
        String pendingId = createVetProfile(vet2, validVetBody("Pending", "Vet"));
        post("/api/v1/admin/veterinarians/" + pendingId + "/deactivate", admin.token);
        ResponseEntity<Map> pendingReactivated = post(
                "/api/v1/admin/veterinarians/" + pendingId + "/activate", admin.token);
        assertThat(pendingReactivated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(pendingReactivated)).containsEntry("active", true);
        assertThat(data(pendingReactivated)).containsEntry("approvalStatus", "PENDING");
        assertThat(publicVetVisible(pendingId)).isFalse();

        // Audit rows carry the acting admin and the veterinarian profile target
        Map<String, Object> vetAudit = auditRow(approvedId, "DEACTIVATE");
        assertThat(vetAudit.get("moderator_id")).isEqualTo(admin.userId);
        assertThat(vetAudit.get("target_type")).isEqualTo("VETERINARIAN_PROFILE");
        assertThat(vetAudit.get("target_id")).isEqualTo(UUID.fromString(approvedId));
        assertThat(vetAudit.get("new_status")).isEqualTo("INACTIVE");

        // Restore is only allowed for deleted content
        assertThat(post("/api/v1/admin/veterinarians/" + approvedId + "/restore", admin.token)
                .getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
    }

    @Test
    void adminSoftDeletesAndRestoresVetProfileAndEnforcesUniqueActiveConstraint() {
        Auth admin = register("ADMIN");
        Auth vet = register("PROVIDER");
        String profileId = createVetProfile(vet, validVetBody("Deleted", "Vet"));
        approveVet(admin, profileId);
        assertThat(publicVetVisible(profileId)).isTrue();

        // Soft-delete
        ResponseEntity<Void> deleted = delete("/api/v1/admin/veterinarians/" + profileId, admin.token);
        assertThat(deleted.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);

        // 13. Deleted veterinarian is excluded from public results
        assertThat(publicVetVisible(profileId)).isFalse();
        // 15. Deleted profile cannot be updated by provider
        assertThat(put("/api/v1/provider/veterinary-profile/me", validVetBody("New", "Name"), vet.token)
                .getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // Restore works when no newer active profile exists
        ResponseEntity<Map> restored = post(
                "/api/v1/admin/veterinarians/" + profileId + "/restore", admin.token);
        assertThat(restored.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(restored).get("deletedAt")).isNull();
        assertThat(publicVetVisible(profileId)).isTrue();
        assertThat(notificationCount(vet.userId, "VETERINARY_DELETED")).isEqualTo(1);
        assertThat(notificationCount(vet.userId, "VETERINARY_RESTORED")).isEqualTo(1);

        // Soft-delete again, provider creates a new profile, then admin restore returns 409 CONFLICT
        assertThat(delete("/api/v1/admin/veterinarians/" + profileId, admin.token)
                .getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        createVetProfile(vet, validVetBody("Replacement", "Vet"));
        ResponseEntity<Map> conflict = post(
                "/api/v1/admin/veterinarians/" + profileId + "/restore", admin.token);
        assertThat(conflict.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    void providerManagesOwnVetProfileActivationAndCannotModifyAnotherOrBypassModeration() {
        Auth admin = register("ADMIN");
        Auth vetA = register("PROVIDER");
        Auth vetB = register("PROVIDER");
        String profileA = createVetProfile(vetA, validVetBody("VetA", "Owner"));
        createVetProfile(vetB, validVetBody("VetB", "Other"));
        approveVet(admin, profileA);

        // Provider can deactivate and reactivate own profile
        ResponseEntity<Map> deact = post("/api/v1/provider/veterinary-profile/me/deactivate", vetA.token);
        assertThat(deact.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(deact)).containsEntry("active", false);
        assertThat(publicVetVisible(profileA)).isFalse();

        ResponseEntity<Map> act = post("/api/v1/provider/veterinary-profile/me/activate", vetA.token);
        assertThat(act.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(act)).containsEntry("active", true);
        assertThat(publicVetVisible(profileA)).isTrue();

        // 14. Provider cannot call admin endpoints on another veterinarian's profile
        assertThat(post("/api/v1/admin/veterinarians/" + profileA + "/deactivate", vetB.token)
                .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(delete("/api/v1/admin/veterinarians/" + profileA, vetB.token)
                .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        // Updating vetB's own profile never affects vetA's profile
        put("/api/v1/provider/veterinary-profile/me", validVetBody("VetBUpdated", "Other"), vetB.token);
        ResponseEntity<Map> checkA = get("/api/v1/provider/veterinary-profile/me", vetA.token);
        assertThat(data(checkA)).containsEntry("firstName", "VetA");
    }

    // ---------------- Helpers ----------------

    private record Auth(UUID userId, String token) {
    }

    private Auth register(String role) {
        String phone = "+9989" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("phoneNumber", phone);
        body.put("password", PASSWORD);
        body.put("firstName", "Test");
        body.put("lastName", "User");

        ResponseEntity<Map> registered = restTemplate.exchange(
                "/api/v1/auth/register", HttpMethod.POST,
                new HttpEntity<>(body, jsonHeaders()), Map.class);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        UUID userId = UUID.fromString((String) ((Map<?, ?>) data(registered).get("user")).get("id"));
        String token = (String) data(registered).get("accessToken");

        if (!"USER".equals(role)) {
            jdbcTemplate.update(
                    "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?",
                    userId, role);
            ResponseEntity<Map> login = restTemplate.exchange(
                    "/api/v1/auth/login", HttpMethod.POST,
                    new HttpEntity<>(Map.of("phoneNumber", phone, "password", PASSWORD), jsonHeaders()),
                    Map.class);
            token = (String) data(login).get("accessToken");
        }
        return new Auth(userId, token);
    }

    private String createBranch(Auth provider, Map<String, Object> body) {
        ResponseEntity<Map> res = restTemplate.exchange(
                "/api/v1/provider/pharmacies", HttpMethod.POST,
                new HttpEntity<>(body, authJson(provider.token)), Map.class);
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return (String) data(res).get("id");
    }

    private void approveBranch(Auth admin, String branchId) {
        assertThat(post("/api/v1/admin/pharmacies/" + branchId + "/approve", admin.token)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private boolean publicBranchVisible(String branchId) {
        ResponseEntity<Map> detail = restTemplate.getForEntity("/api/v1/pharmacies/" + branchId, Map.class);
        ResponseEntity<Map> list = restTemplate.getForEntity("/api/v1/pharmacies?size=50", Map.class);
        boolean inList = extractIds(itemsOf(list)).contains(branchId);
        return detail.getStatusCode() == HttpStatus.OK && inList;
    }

    private String createVetProfile(Auth provider, Map<String, Object> body) {
        ResponseEntity<Map> res = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(body, authJson(provider.token)), Map.class);
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return (String) data(res).get("id");
    }

    private void approveVet(Auth admin, String profileId) {
        assertThat(post("/api/v1/admin/veterinarians/" + profileId + "/approve", admin.token)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private boolean publicVetVisible(String profileId) {
        ResponseEntity<Map> detail = restTemplate.getForEntity("/api/v1/veterinarians/" + profileId, Map.class);
        ResponseEntity<Map> list = restTemplate.getForEntity("/api/v1/veterinarians?size=50", Map.class);
        boolean inList = extractIds(itemsOf(list)).contains(profileId);
        return detail.getStatusCode() == HttpStatus.OK && inList;
    }

    private String userAccountStatus(UUID userId) {
        return jdbcTemplate.queryForObject(
                "SELECT account_status FROM users WHERE id = ?", String.class, userId);
    }

    private int auditCount(String targetId, String actionType) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM moderation_actions WHERE target_id = ? AND action_type = ?",
                Integer.class, UUID.fromString(targetId), actionType);
        return count == null ? 0 : count;
    }

    private int notificationCount(UUID recipient, String type) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM notifications WHERE recipient_user_id = ? AND type = ?",
                Integer.class, recipient, type);
        return count == null ? 0 : count;
    }

    private Map<String, Object> auditRow(String targetId, String actionType) {
        return jdbcTemplate.queryForMap(
                "SELECT moderator_id, target_type, target_id, metadata->>'newStatus' AS new_status "
                        + "FROM moderation_actions WHERE target_id = ? AND action_type = ? "
                        + "ORDER BY created_at DESC LIMIT 1",
                UUID.fromString(targetId), actionType);
    }

    private Map<String, Object> validBranchBody(String name) {
        UUID regionId = jdbcTemplate.queryForObject("SELECT id FROM regions ORDER BY name_uz LIMIT 1", UUID.class);
        UUID districtId = jdbcTemplate.queryForObject(
                "SELECT id FROM districts WHERE region_id = ? ORDER BY name_uz LIMIT 1", UUID.class, regionId);
        Map<String, Object> body = new HashMap<>();
        body.put("name", name);
        body.put("description", "Veterinariya dorixonasi");
        body.put("phone", "+998901234567");
        body.put("regionId", regionId.toString());
        body.put("districtId", districtId.toString());
        body.put("address", "12 Navoi street");
        body.put("workingHours", "09:00-21:00");
        return body;
    }

    private Map<String, Object> validVetBody(String firstName, String lastName) {
        UUID regionId = jdbcTemplate.queryForObject("SELECT id FROM regions ORDER BY name_uz LIMIT 1", UUID.class);
        UUID districtId = jdbcTemplate.queryForObject(
                "SELECT id FROM districts WHERE region_id = ? ORDER BY name_uz LIMIT 1", UUID.class, regionId);
        Map<String, Object> body = new HashMap<>();
        body.put("firstName", firstName);
        body.put("lastName", lastName);
        body.put("professionalTitle", "Veterinary Surgeon");
        body.put("specialization", "Cattle");
        body.put("experienceYears", 7);
        body.put("education", "Samarkand Veterinary Institute");
        body.put("description", "Experienced large-animal vet");
        body.put("phone", "+998901234567");
        body.put("regionId", regionId.toString());
        body.put("districtId", districtId.toString());
        body.put("address", "15 Amir Temur street");
        return body;
    }

    private ResponseEntity<Map> get(String path, String token) {
        return restTemplate.exchange(path, HttpMethod.GET, new HttpEntity<>(authJson(token)), Map.class);
    }

    private ResponseEntity<Map> post(String path, String token) {
        return restTemplate.exchange(path, HttpMethod.POST, new HttpEntity<>(authJson(token)), Map.class);
    }

    private ResponseEntity<Map> put(String path, Map<String, Object> body, String token) {
        return restTemplate.exchange(path, HttpMethod.PUT, new HttpEntity<>(body, authJson(token)), Map.class);
    }

    private ResponseEntity<Void> delete(String path, String token) {
        return restTemplate.exchange(path, HttpMethod.DELETE, new HttpEntity<>(authJson(token)), Void.class);
    }

    private static HttpHeaders jsonHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }

    private static HttpHeaders authJson(String token) {
        HttpHeaders headers = jsonHeaders();
        headers.setBearerAuth(token);
        return headers;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> data(ResponseEntity<Map> response) {
        return (Map<String, Object>) response.getBody().get("data");
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> itemsOf(ResponseEntity<Map> response) {
        return (List<Map<String, Object>>) data(response).get("items");
    }

    private static List<String> extractIds(List<Map<String, Object>> items) {
        return items.stream().map(i -> (String) i.get("id")).toList();
    }
}
