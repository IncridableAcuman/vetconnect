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
 * End-to-end security + workflow tests for the M03 Veterinary API against a real
 * PostgreSQL instance with the full Liquibase schema.
 */
class VeterinaryApiIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    // ---------------- provider creation ----------------

    @Test
    void providerCreatesPendingProfileAndPublicCannotSeeIt() {
        Auth provider = registerProvider();
        Map<String, Object> body = validProfileBody();

        ResponseEntity<Map> created = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile",
                HttpMethod.POST,
                new HttpEntity<>(body, authJson(provider.token)),
                Map.class
        );

        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        Map<String, Object> data = data(created);
        assertThat(data).containsEntry("approvalStatus", "PENDING");
        assertThat(data).containsEntry("providerUserId", provider.userId.toString());
        String profileId = (String) data.get("id");

        // own view works
        ResponseEntity<Map> me = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile/me",
                HttpMethod.GET,
                new HttpEntity<>(authJson(provider.token)),
                Map.class
        );
        assertThat(me.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(me)).containsEntry("approvalStatus", "PENDING");

        // public (guest) cannot see pending profile
        ResponseEntity<Map> publicDetail = restTemplate.getForEntity(
                "/api/v1/veterinarians/" + profileId, Map.class);
        assertThat(publicDetail.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        ResponseEntity<Map> publicList = restTemplate.getForEntity("/api/v1/veterinarians", Map.class);
        assertThat(publicList.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(extractIds((List<Map<String, Object>>) data(publicList).get("items")))
                .doesNotContain(profileId);
    }

    @Test
    void duplicateActiveProfileIsRejected() {
        Auth provider = registerProvider();
        Map<String, Object> body = validProfileBody();

        restTemplate.exchange("/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(body, authJson(provider.token)), Map.class);
        ResponseEntity<Map> duplicate = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(body, authJson(provider.token)), Map.class);

        assertThat(duplicate.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(error(duplicate)).containsEntry("code", "DUPLICATE_VETERINARY_PROFILE");
    }

    // ---------------- ownership / authorization ----------------

    @Test
    void onlyProviderRoleCanUseProviderEndpoints() {
        // GUEST
        ResponseEntity<Map> guest = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(validProfileBody(), jsonHeaders()), Map.class);
        assertThat(guest.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        // USER (not PROVIDER)
        Auth user = register("USER");
        ResponseEntity<Map> userResponse = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(validProfileBody(), authJson(user.token)), Map.class);
        assertThat(userResponse.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        ResponseEntity<Map> userGet = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile/me", HttpMethod.GET,
                new HttpEntity<>(authJson(user.token)), Map.class);
        assertThat(userGet.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void providerCannotReadOrModifyAnotherProvidersProfile() {
        Auth providerA = registerProvider();
        Auth providerB = registerProvider();

        ResponseEntity<Map> createdA = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(validProfileBody(), authJson(providerA.token)), Map.class);
        String profileAId = (String) data(createdA).get("id");

        // provider B's own /me does not expose A's profile
        ResponseEntity<Map> meB = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile/me", HttpMethod.GET,
                new HttpEntity<>(authJson(providerB.token)), Map.class);
        assertThat(meB.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // provider B cannot mutate A: there is no id-based provider endpoint; /me is always own
        Map<String, Object> evil = validProfileBody();
        evil.put("providerUserId", providerA.userId.toString());
        evil.put("approvalStatus", "APPROVED");
        evil.put("reviewedBy", providerB.userId.toString());
        evil.put("rejectionReason", "hacked");
        ResponseEntity<Map> createB = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(evil, authJson(providerB.token)), Map.class);
        assertThat(createB.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        Map<String, Object> bData = data(createB);
        // server derived ownership + server controlled moderation
        assertThat(bData).containsEntry("providerUserId", providerB.userId.toString());
        assertThat(bData).containsEntry("approvalStatus", "PENDING");
        assertThat(bData).containsEntry("rejectionReason", null);
        assertThat(bData.get("id")).isNotEqualTo(profileAId);
    }

    @Test
    void providerCannotChangeModerationFieldsViaUpdate() {
        Auth provider = registerProvider();
        restTemplate.exchange("/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(validProfileBody(), authJson(provider.token)), Map.class);

        Map<String, Object> evil = validProfileBody();
        evil.put("approvalStatus", "APPROVED");
        evil.put("rejectionReason", "x");
        evil.put("reviewedBy", provider.userId.toString());
        evil.put("providerUserId", UUID.randomUUID().toString());
        ResponseEntity<Map> updated = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile/me", HttpMethod.PUT,
                new HttpEntity<>(evil, authJson(provider.token)), Map.class);

        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(updated)).containsEntry("approvalStatus", "PENDING");
        assertThat(data(updated)).containsEntry("providerUserId", provider.userId.toString());
    }

    // ---------------- admin authorization ----------------

    @Test
    void onlyAdminCanModerate() {
        Auth provider = registerProvider();
        String profileId = createProfile(provider);

        // guest
        ResponseEntity<Map> guest = restTemplate.postForEntity(
                "/api/v1/admin/veterinarians/" + profileId + "/approve", null, Map.class);
        assertThat(guest.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        // provider cannot self-approve
        ResponseEntity<Map> selfApprove = restTemplate.exchange(
                "/api/v1/admin/veterinarians/" + profileId + "/approve", HttpMethod.POST,
                new HttpEntity<>(authJson(provider.token)), Map.class);
        assertThat(selfApprove.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // provider cannot list admin queue
        ResponseEntity<Map> providerList = restTemplate.exchange(
                "/api/v1/admin/veterinarians", HttpMethod.GET,
                new HttpEntity<>(authJson(provider.token)), Map.class);
        assertThat(providerList.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // USER cannot moderate
        Auth user = register("USER");
        ResponseEntity<Map> userReject = restTemplate.exchange(
                "/api/v1/admin/veterinarians/" + profileId + "/reject", HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", "not allowed to reject"), authJson(user.token)),
                Map.class);
        assertThat(userReject.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // admin can
        Auth admin = registerAdmin();
        ResponseEntity<Map> approved = restTemplate.exchange(
                "/api/v1/admin/veterinarians/" + profileId + "/approve", HttpMethod.POST,
                new HttpEntity<>(authJson(admin.token)), Map.class);
        assertThat(approved.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(approved)).containsEntry("approvalStatus", "APPROVED");
        assertThat(data(approved)).containsEntry("reviewedBy", admin.userId.toString());
        assertThat(data(approved)).containsKey("reviewedAt");
    }

    // ---------------- full approval workflow ----------------

    @Test
    void fullLifecyclePendingApprovePublicSensitiveEditReapproveRejectResubmit() {
        Auth provider = registerProvider();
        Auth admin = registerAdmin();
        String profileId = createProfile(provider);

        // 1. admin sees pending queue
        ResponseEntity<Map> queue = restTemplate.exchange(
                "/api/v1/admin/veterinarians?status=PENDING", HttpMethod.GET,
                new HttpEntity<>(authJson(admin.token)), Map.class);
        assertThat(queue.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(((List<?>) data(queue).get("items")).size()).isGreaterThanOrEqualTo(1);

        // 1b. admin "ALL" filter returns every status (used by the admin UI)
        ResponseEntity<Map> allStatuses = restTemplate.exchange(
                "/api/v1/admin/veterinarians?status=ALL", HttpMethod.GET,
                new HttpEntity<>(authJson(admin.token)), Map.class);
        assertThat(allStatuses.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(((List<?>) data(allStatuses).get("items")).size()).isGreaterThanOrEqualTo(1);

        // 2. admin detail
        ResponseEntity<Map> adminDetail = restTemplate.exchange(
                "/api/v1/admin/veterinarians/" + profileId, HttpMethod.GET,
                new HttpEntity<>(authJson(admin.token)), Map.class);
        assertThat(adminDetail.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(adminDetail)).containsKey("providerUserId");

        // 3. approve -> publicly visible
        restTemplate.exchange("/api/v1/admin/veterinarians/" + profileId + "/approve",
                HttpMethod.POST, new HttpEntity<>(authJson(admin.token)), Map.class);
        ResponseEntity<Map> publicDetail = restTemplate.getForEntity(
                "/api/v1/veterinarians/" + profileId, Map.class);
        assertThat(publicDetail.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(publicDetail)).containsEntry("firstName", "Sardor");
        // public DTO has no internal moderation data
        assertThat(data(publicDetail)).doesNotContainKeys(
                "approvalStatus", "rejectionReason", "reviewedBy", "reviewedAt",
                "providerUserId", "isOwnerBlocked", "deletedAt");

        // public listing contains it
        ResponseEntity<Map> publicList = restTemplate.getForEntity("/api/v1/veterinarians", Map.class);
        assertThat(((List<?>) data(publicList).get("items")).size()).isGreaterThanOrEqualTo(1);

        // 4. sensitive edit by provider -> PENDING again + hidden from public
        Map<String, Object> edit = validProfileBody();
        edit.put("description", "Completely new description after approval");
        ResponseEntity<Map> updated = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile/me", HttpMethod.PUT,
                new HttpEntity<>(edit, authJson(provider.token)), Map.class);
        assertThat(data(updated)).containsEntry("approvalStatus", "PENDING");
        ResponseEntity<Map> hidden = restTemplate.getForEntity(
                "/api/v1/veterinarians/" + profileId, Map.class);
        assertThat(hidden.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // 5. re-approve
        restTemplate.exchange("/api/v1/admin/veterinarians/" + profileId + "/approve",
                HttpMethod.POST, new HttpEntity<>(authJson(admin.token)), Map.class);
        assertThat(restTemplate.getForEntity("/api/v1/veterinarians/" + profileId, Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);

        // 6. reject requires meaningful reason
        ResponseEntity<Map> noReason = restTemplate.exchange(
                "/api/v1/admin/veterinarians/" + profileId + "/reject", HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", " "), authJson(admin.token)), Map.class);
        assertThat(noReason.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        ResponseEntity<Map> rejected = restTemplate.exchange(
                "/api/v1/admin/veterinarians/" + profileId + "/reject", HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", "professional license could not be verified"),
                        authJson(admin.token)),
                Map.class);
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(rejected)).containsEntry("approvalStatus", "REJECTED");
        assertThat(data(rejected)).containsEntry("rejectionReason", "professional license could not be verified");
        assertThat(data(rejected)).containsEntry("reviewedBy", admin.userId.toString());
        assertThat(data(rejected)).containsKey("reviewedAt");

        // rejected not public
        assertThat(restTemplate.getForEntity("/api/v1/veterinarians/" + profileId, Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // rejected profile visible to provider with reason
        ResponseEntity<Map> providerView = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile/me", HttpMethod.GET,
                new HttpEntity<>(authJson(provider.token)), Map.class);
        assertThat(data(providerView)).containsEntry("approvalStatus", "REJECTED");
        assertThat(data(providerView))
                .containsEntry("rejectionReason", "professional license could not be verified");

        // rejected can be edited + resubmitted
        ResponseEntity<Map> editRejected = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile/me", HttpMethod.PUT,
                new HttpEntity<>(validProfileBody(), authJson(provider.token)), Map.class);
        assertThat(editRejected.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<Map> resubmitted = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile/me/resubmit", HttpMethod.POST,
                new HttpEntity<>(authJson(provider.token)), Map.class);
        assertThat(resubmitted.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(resubmitted)).containsEntry("approvalStatus", "PENDING");
        assertThat(data(resubmitted)).containsEntry("rejectionReason", null);

        // cannot resubmit again from PENDING
        ResponseEntity<Map> resubmitAgain = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile/me/resubmit", HttpMethod.POST,
                new HttpEntity<>(authJson(provider.token)), Map.class);
        assertThat(resubmitAgain.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
    }

    // ---------------- public search + filters ----------------

    @Test
    void publicSearchFiltersAndStableSorting() {
        jdbcTemplate.update("DELETE FROM veterinarian_profiles");
        Auth admin = registerAdmin();

        // create two approved profiles in different regions
        Auth p1 = registerProvider();
        UUID region1 = firstRegionId();
        UUID district1 = firstDistrictId(region1);
        Map<String, Object> body1 = validProfileBody(region1, district1);
        body1.put("firstName", "Sardor");
        body1.put("lastName", "Rahimov");
        body1.put("specialization", "Cattle");
        body1.put("experienceYears", 12);
        String id1 = createProfile(p1, body1);

        Auth p2 = registerProvider();
        UUID region2 = nthRegionId(1);
        UUID district2 = firstDistrictId(region2);
        Map<String, Object> body2 = validProfileBody(region2, district2);
        body2.put("firstName", "Aziza");
        body2.put("lastName", "Karimova");
        body2.put("specialization", "Poultry");
        body2.put("experienceYears", 3);
        String id2 = createProfile(p2, body2);

        restTemplate.exchange("/api/v1/admin/veterinarians/" + id1 + "/approve",
                HttpMethod.POST, new HttpEntity<>(authJson(admin.token)), Map.class);
        restTemplate.exchange("/api/v1/admin/veterinarians/" + id2 + "/approve",
                HttpMethod.POST, new HttpEntity<>(authJson(admin.token)), Map.class);

        // search by name
        assertThat(itemsOf("/api/v1/veterinarians?name=aziza")).hasSize(1);
        assertThat(itemsOf("/api/v1/veterinarians?name=RAHIMOV")).hasSize(1);
        // specialization filter
        assertThat(itemsOf("/api/v1/veterinarians?specialization=Poultry")).hasSize(1);
        assertThat(itemsOf("/api/v1/veterinarians?specialization=Cattle")).hasSize(1);
        // region filter
        assertThat(itemsOf("/api/v1/veterinarians?regionId=" + region1)).hasSize(1);
        // district filter
        assertThat(itemsOf("/api/v1/veterinarians?districtId=" + district2)).hasSize(1);
        // min experience
        assertThat(itemsOf("/api/v1/veterinarians?minExperience=10")).hasSize(1);
        assertThat(itemsOf("/api/v1/veterinarians?minExperience=0")).hasSizeGreaterThanOrEqualTo(2);
        // pagination
        ResponseEntity<Map> page = restTemplate.getForEntity(
                "/api/v1/veterinarians?page=0&size=1", Map.class);
        assertThat(((List<?>) data(page).get("items"))).hasSize(1);
        assertThat(data(page)).containsEntry("size", 1);
        assertThat(((Number) data(page).get("totalElements")).longValue()).isGreaterThanOrEqualTo(2);
        // stable sorting
        List<String> sortedFirst = extractIds(itemsOf("/api/v1/veterinarians?sort=firstName,asc&size=50"));
        List<String> sortedFirstAgain = extractIds(itemsOf("/api/v1/veterinarians?sort=firstName,asc&size=50"));
        assertThat(sortedFirst).isEqualTo(sortedFirstAgain);
    }

    // ---------------- region/district validation ----------------

    @Test
    void regionDistrictConsistencyIsValidated() {
        Auth provider = registerProvider();
        UUID region1 = firstRegionId();
        UUID region2 = nthRegionId(1);
        UUID districtOfRegion1 = firstDistrictId(region1);

        // district belongs to a different region
        Map<String, Object> bad = validProfileBody(region2, districtOfRegion1);
        ResponseEntity<Map> response = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(bad, authJson(provider.token)), Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        // unknown region
        Map<String, Object> unknownRegion = validProfileBody(UUID.randomUUID(), districtOfRegion1);
        ResponseEntity<Map> response2 = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(unknownRegion, authJson(provider.token)), Map.class);
        assertThat(response2.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        // unknown district
        Map<String, Object> unknownDistrict = validProfileBody(region1, UUID.randomUUID());
        ResponseEntity<Map> response3 = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(unknownDistrict, authJson(provider.token)), Map.class);
        assertThat(response3.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void beanValidationRejectsInvalidExperienceAndMissingFields() {
        Auth provider = registerProvider();

        Map<String, Object> negative = validProfileBody();
        negative.put("experienceYears", -1);
        assertThat(restTemplate.exchange("/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(negative, authJson(provider.token)), Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        Map<String, Object> huge = validProfileBody();
        huge.put("experienceYears", 999);
        assertThat(restTemplate.exchange("/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(huge, authJson(provider.token)), Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        Map<String, Object> missing = validProfileBody();
        missing.remove("firstName");
        assertThat(restTemplate.exchange("/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(missing, authJson(provider.token)), Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void publicEndpointsAreAccessibleWithoutAuthentication() {
        ResponseEntity<Map> list = restTemplate.getForEntity("/api/v1/veterinarians", Map.class);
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
                "/api/v1/auth/register", HttpMethod.POST, new HttpEntity<>(body, jsonHeaders()), Map.class);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        UUID userId = UUID.fromString((String) ((Map<?, ?>) data(registered).get("user")).get("id"));
        String token = (String) data(registered).get("accessToken");

        // grant role directly in DB (provider application flow tested in Identity; admin bootstrap in Identity)
        if (!"USER".equals(role)) {
            jdbcTemplate.update(
                    """
                    INSERT INTO user_roles (user_id, role_id)
                    SELECT ?, id FROM roles WHERE name = ?
                    """,
                    userId, role
            );
            // token issued at registration only has USER; re-login to pick up the granted role
            ResponseEntity<Map> login = restTemplate.exchange(
                    "/api/v1/auth/login", HttpMethod.POST,
                    new HttpEntity<>(Map.of("phoneNumber", phone, "password", PASSWORD), jsonHeaders()),
                    Map.class
            );
            token = (String) data(login).get("accessToken");
        }
        return new Auth(userId, token);
    }

    private String createProfile(Auth provider) {
        return createProfile(provider, validProfileBody());
    }

    private String createProfile(Auth provider, Map<String, Object> body) {
        ResponseEntity<Map> created = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile", HttpMethod.POST,
                new HttpEntity<>(body, authJson(provider.token)), Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return (String) data(created).get("id");
    }

    private Map<String, Object> validProfileBody() {
        return validProfileBody(firstRegionId(), firstDistrictId(firstRegionId()));
    }

    private Map<String, Object> validProfileBody(UUID regionId, UUID districtId) {
        Map<String, Object> body = new HashMap<>();
        body.put("firstName", "Sardor");
        body.put("lastName", "Rahimov");
        body.put("professionalTitle", "Dr. vet. med.");
        body.put("specialization", "Cattle");
        body.put("experienceYears", 8);
        body.put("education", "Tashkent Veterinary Institute");
        body.put("description", "Experienced cattle veterinarian");
        body.put("phone", "+998901234567");
        body.put("regionId", regionId.toString());
        body.put("districtId", districtId.toString());
        body.put("address", "12 Navoi street");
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

    private List<Map<String, Object>> itemsOf(String path) {
        ResponseEntity<Map> response = restTemplate.getForEntity(path, Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> items = (List<Map<String, Object>>) data(response).get("items");
        return items;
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

    @SuppressWarnings("unchecked")
    private static Map<String, Object> error(ResponseEntity<Map> response) {
        return (Map<String, Object>) response.getBody().get("error");
    }
}
