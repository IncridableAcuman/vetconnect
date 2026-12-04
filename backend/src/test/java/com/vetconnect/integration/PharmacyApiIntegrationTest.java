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
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * End-to-end security + workflow tests for the M04 Pharmacy API against a real
 * PostgreSQL instance with the full Liquibase schema.
 */
class PharmacyApiIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    // ---------------- provider creation ----------------

    @Test
    void providerCreatesPendingBranchesAndPublicCannotSeeThem() {
        Auth provider = registerProvider();
        String branchId = createBranch(provider, validBranchBody("Markaziy dorixona"));

        ResponseEntity<Map> me = restTemplate.exchange(
                "/api/v1/provider/pharmacies/" + branchId,
                HttpMethod.GET,
                new HttpEntity<>(authJson(provider.token)),
                Map.class
        );
        assertThat(me.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(me)).containsEntry("approvalStatus", "PENDING");
        assertThat(data(me)).containsEntry("providerUserId", provider.userId.toString());

        ResponseEntity<Map> publicDetail = restTemplate.getForEntity(
                "/api/v1/pharmacies/" + branchId, Map.class);
        assertThat(publicDetail.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        ResponseEntity<Map> publicList = restTemplate.getForEntity("/api/v1/pharmacies", Map.class);
        assertThat(publicList.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(extractIds(itemsOf(publicList))).doesNotContain(branchId);
    }

    @Test
    void providerCanCreateAndManageMultipleBranches() {
        Auth provider = registerProvider();
        String first = createBranch(provider, validBranchBody("Markaziy dorixona"));
        String second = createBranch(provider, validBranchBody("Yunusobod filiali"));

        assertThat(first).isNotEqualTo(second);

        ResponseEntity<Map> list = restTemplate.exchange(
                "/api/v1/provider/pharmacies?page=0&size=20",
                HttpMethod.GET,
                new HttpEntity<>(authJson(provider.token)),
                Map.class
        );
        assertThat(list.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(extractIds(itemsOf(list))).contains(first, second);
        assertThat(((Number) data(list).get("totalElements")).longValue())
                .isGreaterThanOrEqualTo(2);

        // Editing one branch leaves the other untouched.
        Map<String, Object> edit = validBranchBody("Markaziy dorixona yangi");
        ResponseEntity<Map> updated = restTemplate.exchange(
                "/api/v1/provider/pharmacies/" + first,
                HttpMethod.PUT,
                new HttpEntity<>(edit, authJson(provider.token)),
                Map.class
        );
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(updated)).containsEntry("name", "Markaziy dorixona yangi");

        ResponseEntity<Map> secondDetail = restTemplate.exchange(
                "/api/v1/provider/pharmacies/" + second,
                HttpMethod.GET,
                new HttpEntity<>(authJson(provider.token)),
                Map.class
        );
        assertThat(data(secondDetail)).containsEntry("name", "Yunusobod filiali");
    }

    // ---------------- ownership / authorization ----------------

    @Test
    void onlyProviderRoleCanUseProviderEndpoints() {
        ResponseEntity<Map> guest = restTemplate.exchange(
                "/api/v1/provider/pharmacies",
                HttpMethod.POST,
                new HttpEntity<>(validBranchBody("Guest branch"), jsonHeaders()),
                Map.class
        );
        assertThat(guest.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        Auth user = register("USER");
        ResponseEntity<Map> userCreate = restTemplate.exchange(
                "/api/v1/provider/pharmacies",
                HttpMethod.POST,
                new HttpEntity<>(validBranchBody("User branch"), authJson(user.token)),
                Map.class
        );
        assertThat(userCreate.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        ResponseEntity<Map> userList = restTemplate.exchange(
                "/api/v1/provider/pharmacies",
                HttpMethod.GET,
                new HttpEntity<>(authJson(user.token)),
                Map.class
        );
        assertThat(userList.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void providerCannotReadOrModifyAnotherProvidersBranch() {
        Auth providerA = registerProvider();
        Auth providerB = registerProvider();
        String branchA = createBranch(providerA, validBranchBody("A dorixonasi"));

        ResponseEntity<Map> listB = restTemplate.exchange(
                "/api/v1/provider/pharmacies",
                HttpMethod.GET,
                new HttpEntity<>(authJson(providerB.token)),
                Map.class
        );
        assertThat(extractIds(itemsOf(listB))).doesNotContain(branchA);

        ResponseEntity<Map> getB = restTemplate.exchange(
                "/api/v1/provider/pharmacies/" + branchA,
                HttpMethod.GET,
                new HttpEntity<>(authJson(providerB.token)),
                Map.class
        );
        assertThat(getB.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        ResponseEntity<Map> updateB = restTemplate.exchange(
                "/api/v1/provider/pharmacies/" + branchA,
                HttpMethod.PUT,
                new HttpEntity<>(validBranchBody("stolen"), authJson(providerB.token)),
                Map.class
        );
        assertThat(updateB.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        ResponseEntity<Map> resubmitB = restTemplate.exchange(
                "/api/v1/provider/pharmacies/" + branchA + "/resubmit",
                HttpMethod.POST,
                new HttpEntity<>(authJson(providerB.token)),
                Map.class
        );
        assertThat(resubmitB.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void providerCannotChangeModerationFieldsViaPayload() {
        Auth provider = registerProvider();
        Map<String, Object> evil = validBranchBody("Branch");
        evil.put("approvalStatus", "APPROVED");
        evil.put("rejectionReason", "x");
        evil.put("reviewedBy", provider.userId.toString());
        evil.put("providerUserId", UUID.randomUUID().toString());

        ResponseEntity<Map> created = restTemplate.exchange(
                "/api/v1/provider/pharmacies",
                HttpMethod.POST,
                new HttpEntity<>(evil, authJson(provider.token)),
                Map.class
        );
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(data(created)).containsEntry("approvalStatus", "PENDING");
        assertThat(data(created)).containsEntry("providerUserId", provider.userId.toString());
        assertThat(data(created)).containsEntry("rejectionReason", null);
    }

    // ---------------- admin authorization ----------------

    @Test
    void onlyAdminCanModerate() {
        Auth provider = registerProvider();
        String branchId = createBranch(provider, validBranchBody("Moderatsiya dorixonasi"));

        ResponseEntity<Map> guest = restTemplate.postForEntity(
                "/api/v1/admin/pharmacies/" + branchId + "/approve", null, Map.class);
        assertThat(guest.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        ResponseEntity<Map> selfApprove = restTemplate.exchange(
                "/api/v1/admin/pharmacies/" + branchId + "/approve",
                HttpMethod.POST,
                new HttpEntity<>(authJson(provider.token)),
                Map.class
        );
        assertThat(selfApprove.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        ResponseEntity<Map> providerList = restTemplate.exchange(
                "/api/v1/admin/pharmacies",
                HttpMethod.GET,
                new HttpEntity<>(authJson(provider.token)),
                Map.class
        );
        assertThat(providerList.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        Auth user = register("USER");
        ResponseEntity<Map> userReject = restTemplate.exchange(
                "/api/v1/admin/pharmacies/" + branchId + "/reject",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", "not allowed to reject"), authJson(user.token)),
                Map.class
        );
        assertThat(userReject.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        Auth admin = registerAdmin();
        ResponseEntity<Map> approved = restTemplate.exchange(
                "/api/v1/admin/pharmacies/" + branchId + "/approve",
                HttpMethod.POST,
                new HttpEntity<>(authJson(admin.token)),
                Map.class
        );
        assertThat(approved.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(approved)).containsEntry("approvalStatus", "APPROVED");
        assertThat(data(approved)).containsEntry("reviewedBy", admin.userId.toString());
        assertThat(data(approved)).containsKey("reviewedAt");
    }

    // ---------------- full approval workflow ----------------

    @Test
    void fullLifecyclePendingApproveSensitiveEditReapproveRejectResubmit() {
        Auth provider = registerProvider();
        Auth admin = registerAdmin();
        String name = "Lifecycle dorixonasi " + UUID.randomUUID();
        String branchId = createBranch(provider, validBranchBody(name));

        // 1. admin sees pending queue
        ResponseEntity<Map> queue = restTemplate.exchange(
                "/api/v1/admin/pharmacies?status=PENDING",
                HttpMethod.GET,
                new HttpEntity<>(authJson(admin.token)),
                Map.class
        );
        assertThat(queue.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(extractIds(itemsOf(queue))).contains(branchId);

        // 2. admin detail
        ResponseEntity<Map> adminDetail = restTemplate.exchange(
                "/api/v1/admin/pharmacies/" + branchId,
                HttpMethod.GET,
                new HttpEntity<>(authJson(admin.token)),
                Map.class
        );
        assertThat(adminDetail.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(adminDetail)).containsKey("providerUserId");

        // 3. approve -> publicly visible, no internal moderation data
        restTemplate.exchange("/api/v1/admin/pharmacies/" + branchId + "/approve",
                HttpMethod.POST, new HttpEntity<>(authJson(admin.token)), Map.class);
        ResponseEntity<Map> publicDetail = restTemplate.getForEntity(
                "/api/v1/pharmacies/" + branchId, Map.class);
        assertThat(publicDetail.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(publicDetail)).containsEntry("name", name);
        assertThat(data(publicDetail)).doesNotContainKeys(
                "approvalStatus", "rejectionReason", "reviewedBy", "reviewedAt",
                "providerUserId", "ownerBlocked", "isOwnerBlocked", "deletedAt");

        // 4. sensitive edit -> PENDING + hidden from public
        Map<String, Object> edit = validBranchBody(name);
        edit.put("workingHours", "08:00-22:00");
        ResponseEntity<Map> updated = restTemplate.exchange(
                "/api/v1/provider/pharmacies/" + branchId,
                HttpMethod.PUT,
                new HttpEntity<>(edit, authJson(provider.token)),
                Map.class
        );
        assertThat(data(updated)).containsEntry("approvalStatus", "PENDING");
        assertThat(restTemplate.getForEntity("/api/v1/pharmacies/" + branchId, Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // 5. re-approve
        restTemplate.exchange("/api/v1/admin/pharmacies/" + branchId + "/approve",
                HttpMethod.POST, new HttpEntity<>(authJson(admin.token)), Map.class);
        assertThat(restTemplate.getForEntity("/api/v1/pharmacies/" + branchId, Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);

        // 6. reject requires a meaningful reason
        ResponseEntity<Map> noReason = restTemplate.exchange(
                "/api/v1/admin/pharmacies/" + branchId + "/reject",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", " "), authJson(admin.token)),
                Map.class
        );
        assertThat(noReason.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        ResponseEntity<Map> rejected = restTemplate.exchange(
                "/api/v1/admin/pharmacies/" + branchId + "/reject",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", "license could not be verified"),
                        authJson(admin.token)),
                Map.class
        );
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(rejected)).containsEntry("approvalStatus", "REJECTED");
        assertThat(data(rejected)).containsEntry("rejectionReason", "license could not be verified");
        assertThat(data(rejected)).containsEntry("reviewedBy", admin.userId.toString());

        // rejected not public, but visible to the owner with its reason
        assertThat(restTemplate.getForEntity("/api/v1/pharmacies/" + branchId, Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        ResponseEntity<Map> providerView = restTemplate.exchange(
                "/api/v1/provider/pharmacies/" + branchId,
                HttpMethod.GET,
                new HttpEntity<>(authJson(provider.token)),
                Map.class
        );
        assertThat(data(providerView)).containsEntry("approvalStatus", "REJECTED");
        assertThat(data(providerView))
                .containsEntry("rejectionReason", "license could not be verified");

        // rejected can be edited + resubmitted
        restTemplate.exchange("/api/v1/provider/pharmacies/" + branchId,
                HttpMethod.PUT, new HttpEntity<>(validBranchBody(name), authJson(provider.token)),
                Map.class);
        ResponseEntity<Map> resubmitted = restTemplate.exchange(
                "/api/v1/provider/pharmacies/" + branchId + "/resubmit",
                HttpMethod.POST,
                new HttpEntity<>(authJson(provider.token)),
                Map.class
        );
        assertThat(resubmitted.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(resubmitted)).containsEntry("approvalStatus", "PENDING");
        assertThat(data(resubmitted)).containsEntry("rejectionReason", null);

        // cannot resubmit again from PENDING
        ResponseEntity<Map> resubmitAgain = restTemplate.exchange(
                "/api/v1/provider/pharmacies/" + branchId + "/resubmit",
                HttpMethod.POST,
                new HttpEntity<>(authJson(provider.token)),
                Map.class
        );
        assertThat(resubmitAgain.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
    }

    // ---------------- public search + filters ----------------

    @Test
    void publicSearchFiltersByRegionAndDistrict() {
        Auth admin = registerAdmin();
        UUID region1 = firstRegionId();
        UUID district1 = firstDistrictId(region1);
        UUID region2 = nthRegionId(1);
        UUID district2 = firstDistrictId(region2);

        Auth p1 = registerProvider();
        String unique1 = "Alfa dorixona " + UUID.randomUUID();
        String id1 = createBranch(p1, validBranchBody(unique1, region1, district1));

        Auth p2 = registerProvider();
        String unique2 = "Beta dorixona " + UUID.randomUUID();
        String id2 = createBranch(p2, validBranchBody(unique2, region2, district2));

        restTemplate.exchange("/api/v1/admin/pharmacies/" + id1 + "/approve",
                HttpMethod.POST, new HttpEntity<>(authJson(admin.token)), Map.class);
        restTemplate.exchange("/api/v1/admin/pharmacies/" + id2 + "/approve",
                HttpMethod.POST, new HttpEntity<>(authJson(admin.token)), Map.class);

        assertThat(extractIds(itemsOf("/api/v1/pharmacies?name=" + encode(unique1))))
                .containsExactly(id1);
        assertThat(extractIds(itemsOf("/api/v1/pharmacies?q=" + encode(unique2))))
                .containsExactly(id2);
        assertThat(extractIds(itemsOf("/api/v1/pharmacies?regionId=" + region1)))
                .contains(id1)
                .doesNotContain(id2);
        assertThat(extractIds(itemsOf("/api/v1/pharmacies?districtId=" + district2)))
                .contains(id2)
                .doesNotContain(id1);

        // pagination + stable sorting
        ResponseEntity<Map> page = restTemplate.getForEntity(
                "/api/v1/pharmacies?page=0&size=1&sort=name,asc", Map.class);
        assertThat(((List<?>) data(page).get("items"))).hasSize(1);
        assertThat(data(page)).containsEntry("size", 1);
        List<String> sortedFirst = extractIds(
                itemsOf("/api/v1/pharmacies?sort=name,asc&size=50"));
        List<String> sortedAgain = extractIds(
                itemsOf("/api/v1/pharmacies?sort=name,asc&size=50"));
        assertThat(sortedFirst).isEqualTo(sortedAgain);
    }

    // ---------------- region/district validation ----------------

    @Test
    void regionDistrictConsistencyIsValidated() {
        Auth provider = registerProvider();
        UUID region1 = firstRegionId();
        UUID region2 = nthRegionId(1);
        UUID districtOfRegion1 = firstDistrictId(region1);

        Map<String, Object> mismatched = validBranchBody("Bad branch", region2, districtOfRegion1);
        assertThat(restTemplate.exchange("/api/v1/provider/pharmacies", HttpMethod.POST,
                new HttpEntity<>(mismatched, authJson(provider.token)), Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        Map<String, Object> unknownRegion =
                validBranchBody("Bad branch", UUID.randomUUID(), districtOfRegion1);
        assertThat(restTemplate.exchange("/api/v1/provider/pharmacies", HttpMethod.POST,
                new HttpEntity<>(unknownRegion, authJson(provider.token)), Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        Map<String, Object> unknownDistrict =
                validBranchBody("Bad branch", region1, UUID.randomUUID());
        assertThat(restTemplate.exchange("/api/v1/provider/pharmacies", HttpMethod.POST,
                new HttpEntity<>(unknownDistrict, authJson(provider.token)), Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void beanValidationRejectsMissingFields() {
        Auth provider = registerProvider();

        Map<String, Object> missingName = validBranchBody("Branch");
        missingName.remove("name");
        assertThat(restTemplate.exchange("/api/v1/provider/pharmacies", HttpMethod.POST,
                new HttpEntity<>(missingName, authJson(provider.token)), Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        Map<String, Object> missingHours = validBranchBody("Branch");
        missingHours.remove("workingHours");
        assertThat(restTemplate.exchange("/api/v1/provider/pharmacies", HttpMethod.POST,
                new HttpEntity<>(missingHours, authJson(provider.token)), Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void publicEndpointsAreAccessibleWithoutAuthentication() {
        ResponseEntity<Map> list = restTemplate.getForEntity("/api/v1/pharmacies", Map.class);
        assertThat(list.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(list.getBody()).containsEntry("success", true);
    }

    // ---------------- helpers ----------------

    private record Auth(UUID userId, String token) {
    }

    private static String randomPhone() {
        return "+9989" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999));
    }

    private Auth registerProvider() {
        return register("PROVIDER");
    }

    private Auth registerAdmin() {
        return register("ADMIN");
    }

    private Auth register(String role) {
        String phone = randomPhone();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("phoneNumber", phone);
        body.put("password", PASSWORD);
        body.put("firstName", "Test");
        body.put("lastName", "User");

        ResponseEntity<Map> registered = restTemplate.exchange(
                "/api/v1/auth/register", HttpMethod.POST,
                new HttpEntity<>(body, jsonHeaders()), Map.class);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        UUID userId = UUID.fromString(
                (String) ((Map<?, ?>) data(registered).get("user")).get("id"));
        String token = (String) data(registered).get("accessToken");

        if (!"USER".equals(role)) {
            jdbcTemplate.update(
                    """
                    INSERT INTO user_roles (user_id, role_id)
                    SELECT ?, id FROM roles WHERE name = ?
                    """,
                    userId, role
            );
            ResponseEntity<Map> login = restTemplate.exchange(
                    "/api/v1/auth/login", HttpMethod.POST,
                    new HttpEntity<>(Map.of("phoneNumber", phone, "password", PASSWORD),
                            jsonHeaders()),
                    Map.class
            );
            token = (String) data(login).get("accessToken");
        }
        return new Auth(userId, token);
    }

    private String createBranch(Auth provider, Map<String, Object> body) {
        ResponseEntity<Map> created = restTemplate.exchange(
                "/api/v1/provider/pharmacies",
                HttpMethod.POST,
                new HttpEntity<>(body, authJson(provider.token)),
                Map.class
        );
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return (String) data(created).get("id");
    }

    private Map<String, Object> validBranchBody(String name) {
        return validBranchBody(name, firstRegionId(), firstDistrictId(firstRegionId()));
    }

    private Map<String, Object> validBranchBody(String name, UUID regionId, UUID districtId) {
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

    private UUID firstRegionId() {
        return nthRegionId(0);
    }

    private UUID nthRegionId(int n) {
        return jdbcTemplate.queryForObject(
                "SELECT id FROM regions ORDER BY name_uz LIMIT 1 OFFSET ?", UUID.class, n);
    }

    private UUID firstDistrictId(UUID regionId) {
        return jdbcTemplate.queryForObject(
                "SELECT id FROM districts WHERE region_id = ? ORDER BY name_uz LIMIT 1",
                UUID.class, regionId);
    }

    private static String encode(String value) {
        return java.net.URLEncoder.encode(value, java.nio.charset.StandardCharsets.UTF_8);
    }

    private List<Map<String, Object>> itemsOf(String path) {
        ResponseEntity<Map> response = restTemplate.getForEntity(path, Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return itemsOf(response);
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> itemsOf(ResponseEntity<Map> response) {
        return (List<Map<String, Object>>) data(response).get("items");
    }

    private static List<String> extractIds(List<Map<String, Object>> items) {
        return items.stream().map(i -> (String) i.get("id")).toList();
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
}
