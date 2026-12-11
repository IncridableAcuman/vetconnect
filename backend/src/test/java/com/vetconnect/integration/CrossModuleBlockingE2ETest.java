package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.refresh;
import static com.vetconnect.integration.IdentityApiTestSupport.refreshCookie;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static com.vetconnect.integration.IdentityApiTestSupport.userId;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.core.io.ByteArrayResource;

/**
 * M06.6 cross-module blocking E2E (spec §4G/§6.6/§6.7/§6.10): blocking one
 * PROVIDER owner through the real admin endpoint hides their approved content
 * in every module (veterinary, pharmacy, livestock incl. photos), revokes the
 * session family, and unblocking restores only eligible (APPROVED/ACTIVE)
 * content — REJECTED, PENDING, SOLD and deleted content stays hidden.
 */
class CrossModuleBlockingE2ETest extends AbstractPostgresIntegrationTest {

    private record Session(UUID userId, String phone, String accessToken, String refreshCookie) {
    }

    private static final String PASSWORD = "Password123";
    private static final String ADMIN_PASSWORD = "AdminPassword1";

    @Autowired private TestRestTemplate restTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void blockHidesOwnerContentAcrossAllModulesAndUnblockRestoresOnlyEligibleContent() {
        Session admin = registerWithRole("ADMIN", ADMIN_PASSWORD);
        Session owner = registerWithRole("PROVIDER", PASSWORD);
        String ownerRefreshCookie = owner.refreshCookie();

        // --- eligible content: approved in each module -------------------
        UUID vetId = createVetProfile(owner);
        approveAsAdmin("/api/v1/admin/veterinarians/", vetId, admin);

        UUID branchOk = createBranch(owner, "Blockable Pharmacy " + UUID.randomUUID());
        approveAsAdmin("/api/v1/admin/pharmacies/", branchOk, admin);

        UUID listingOk = createListing(owner, "Blockable listing " + UUID.randomUUID());
        UUID photoId = uploadPhoto(owner, listingOk);
        approveAsAdmin("/api/v1/admin/livestock/", listingOk, admin);

        // --- ineligible content: must never become public via unblock ----
        UUID branchRejected = createBranch(owner, "Rejected Pharmacy " + UUID.randomUUID());
        rejectAsAdmin("/api/v1/admin/pharmacies/", branchRejected, admin, "License expired");

        UUID listingSold = createListing(owner, "Sold listing " + UUID.randomUUID());
        approveAsAdmin("/api/v1/admin/livestock/", listingSold, admin);
        markSold(owner, listingSold);

        UUID listingPending = createListing(owner, "Pending listing " + UUID.randomUUID());

        UUID listingDeleted = createListing(owner, "Deleted listing " + UUID.randomUUID());
        approveAsAdmin("/api/v1/admin/livestock/", listingDeleted, admin);
        deleteListing(owner, listingDeleted);

        // Baseline visibility before the block.
        assertThat(publicStatus("/api/v1/veterinarians/", vetId)).isEqualTo(HttpStatus.OK);
        assertThat(publicStatus("/api/v1/pharmacies/", branchOk)).isEqualTo(HttpStatus.OK);
        assertThat(publicStatus("/api/v1/livestock/", listingOk)).isEqualTo(HttpStatus.OK);
        assertThat(publicPhotoStatus(listingOk, photoId)).isEqualTo(HttpStatus.OK);
        assertThat(publicStatus("/api/v1/pharmacies/", branchRejected)).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(publicStatus("/api/v1/livestock/", listingSold)).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(publicStatus("/api/v1/livestock/", listingPending)).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(publicStatus("/api/v1/livestock/", listingDeleted)).isEqualTo(HttpStatus.NOT_FOUND);

        // --- block through the real admin endpoint ------------------------
        ResponseEntity<Map> blocked = post(
                "/api/v1/admin/users/" + owner.userId() + "/block", admin,
                Map.of("reason", "Repeated policy violations"));
        assertThat(blocked.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(auditCount(owner.userId(), "BLOCK_USER")).isEqualTo(1);

        // Approved content in every module (incl. photo bytes) is now hidden.
        assertThat(publicStatus("/api/v1/veterinarians/", vetId)).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(publicStatus("/api/v1/pharmacies/", branchOk)).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(publicStatus("/api/v1/livestock/", listingOk)).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(publicPhotoStatus(listingOk, photoId)).isEqualTo(HttpStatus.NOT_FOUND);

        // Blocked identity: login, existing access token and refresh all fail.
        assertThat(login(restTemplate, owner.phone(), PASSWORD).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        ResponseEntity<Map> meWhileBlocked = restTemplate.exchange(
                "/api/v1/users/me", HttpMethod.GET,
                new HttpEntity<>(bearer(owner.accessToken())), Map.class);
        assertThat(meWhileBlocked.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(codeOf(meWhileBlocked)).isEqualTo("ACCOUNT_BLOCKED");
        assertThat(refresh(restTemplate, ownerRefreshCookie).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);

        // --- unblock restores only eligible content -----------------------
        ResponseEntity<Map> unblocked = post(
                "/api/v1/admin/users/" + owner.userId() + "/unblock", admin,
                Map.of("reason", "Appeal approved"));
        assertThat(unblocked.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(auditCount(owner.userId(), "UNBLOCK_USER")).isEqualTo(1);
        assertThat(auditCount(owner.userId(), "BLOCK_USER")).isEqualTo(1);

        assertThat(publicStatus("/api/v1/veterinarians/", vetId)).isEqualTo(HttpStatus.OK);
        assertThat(publicStatus("/api/v1/pharmacies/", branchOk)).isEqualTo(HttpStatus.OK);
        assertThat(publicStatus("/api/v1/livestock/", listingOk)).isEqualTo(HttpStatus.OK);
        assertThat(publicPhotoStatus(listingOk, photoId)).isEqualTo(HttpStatus.OK);

        // REJECTED / SOLD / PENDING / deleted content is NOT restored.
        assertThat(publicStatus("/api/v1/pharmacies/", branchRejected)).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(publicStatus("/api/v1/livestock/", listingSold)).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(publicStatus("/api/v1/livestock/", listingPending)).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(publicStatus("/api/v1/livestock/", listingDeleted)).isEqualTo(HttpStatus.NOT_FOUND);

        // The owner can authenticate again after unblocking.
        assertThat(login(restTemplate, owner.phone(), PASSWORD).getStatusCode())
                .isEqualTo(HttpStatus.OK);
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

    private Session registerWithRole(String role, String password) {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, password, "Block", role, null);
        UUID id = userId(registered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?",
                id, role);
        ResponseEntity<Map> loggedIn = login(restTemplate, phone, password);
        return new Session(
                id, phone, accessToken(loggedIn), refreshCookie(loggedIn));
    }

    private UUID createVetProfile(Session provider) {
        UUID regionId = firstRegion();
        UUID districtId = firstDistrict(regionId);
        ResponseEntity<Map> created = restTemplate.postForEntity(
                "/api/v1/provider/veterinary-profile",
                new HttpEntity<>(body(
                        "firstName", "Block",
                        "lastName", "Doctor",
                        "professionalTitle", "Dr. vet. med.",
                        "specialization", "Cattle",
                        "experienceYears", 9,
                        "education", "Veterinary institute",
                        "description", "Cross-module block profile",
                        "phone", "+998901112266",
                        "regionId", regionId.toString(),
                        "districtId", districtId.toString(),
                        "address", "5 Block street"),
                        bearer(provider.accessToken())),
                Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString(String.valueOf(data(created).get("id")));
    }

    private UUID createBranch(Session provider, String name) {
        UUID regionId = firstRegion();
        UUID districtId = firstDistrict(regionId);
        ResponseEntity<Map> created = restTemplate.postForEntity(
                "/api/v1/provider/pharmacies",
                new HttpEntity<>(body(
                        "name", name,
                        "description", "Cross-module block branch",
                        "phone", "+998901112277",
                        "regionId", regionId.toString(),
                        "districtId", districtId.toString(),
                        "address", "6 Block street",
                        "workingHours", "08:00-20:00"),
                        bearer(provider.accessToken())),
                Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString(String.valueOf(data(created).get("id")));
    }

    private UUID createListing(Session owner, String title) {
        UUID regionId = firstRegion();
        UUID districtId = firstDistrict(regionId);
        ResponseEntity<Map> created = restTemplate.postForEntity(
                "/api/v1/my/livestock",
                new HttpEntity<>(body(
                        "title", title,
                        "livestockType", "CATTLE",
                        "breed", "Simmental",
                        "ageInMonths", 30,
                        "quantity", 2,
                        "price", 1000000,
                        "currency", "UZS",
                        "description", "Cross-module block listing",
                        "regionId", regionId.toString(),
                        "districtId", districtId.toString(),
                        "address", "7 Block street",
                        "contactPhone", "+998901112288",
                        "gender", "MALE"),
                        bearer(owner.accessToken())),
                Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString(String.valueOf(data(created).get("id")));
    }

    private UUID uploadPhoto(Session owner, UUID listingId) {
        byte[] png = new byte[]{
                (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3};
        ByteArrayResource resource = new ByteArrayResource(png) {
            @Override
            public String getFilename() {
                return "cow.png";
            }
        };
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("file", resource);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(org.springframework.http.MediaType.MULTIPART_FORM_DATA);
        headers.set(HttpHeaders.AUTHORIZATION, "Bearer " + owner.accessToken());
        ResponseEntity<Map> uploaded = restTemplate.postForEntity(
                "/api/v1/my/livestock/" + listingId + "/photos",
                new HttpEntity<>(body, headers), Map.class);
        assertThat(uploaded.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString(String.valueOf(data(uploaded).get("id")));
    }

    private void approveAsAdmin(String prefix, UUID id, Session admin) {
        ResponseEntity<Map> response = post(prefix + id + "/approve", admin, Map.of());
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private void rejectAsAdmin(String prefix, UUID id, Session admin, String reason) {
        ResponseEntity<Map> response = post(
                prefix + id + "/reject", admin, Map.of("reason", reason));
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private void markSold(Session owner, UUID listingId) {
        // Status changes go through the dedicated owner endpoint; the field
        // name in the payload is listingStatus.
        ResponseEntity<Map> updated = restTemplate.exchange(
                "/api/v1/my/livestock/" + listingId + "/status", HttpMethod.PATCH,
                new HttpEntity<>(Map.of("listingStatus", "SOLD"), bearer(owner.accessToken())),
                Map.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(updated).get("listingStatus")).isEqualTo("SOLD");
    }

    private void deleteListing(Session owner, UUID listingId) {
        ResponseEntity<Void> deleted = restTemplate.exchange(
                "/api/v1/my/livestock/" + listingId, HttpMethod.DELETE,
                new HttpEntity<>(bearer(owner.accessToken())), Void.class);
        assertThat(deleted.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
    }

    private HttpStatusCode publicStatus(String prefix, UUID id) {
        return restTemplate.exchange(
                prefix + id, HttpMethod.GET, null, Map.class).getStatusCode();
    }

    private HttpStatusCode publicPhotoStatus(UUID listingId, UUID photoId) {
        return restTemplate.exchange(
                "/api/v1/livestock/" + listingId + "/photos/" + photoId,
                HttpMethod.GET, null, byte[].class).getStatusCode();
    }

    private ResponseEntity<Map> post(String url, Session session, Map<String, Object> body) {
        return restTemplate.exchange(
                url, HttpMethod.POST,
                new HttpEntity<>(body, bearer(session.accessToken())), Map.class);
    }

    private long auditCount(UUID targetId, String actionType) {
        Long count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM moderation_actions "
                        + "WHERE target_id = ? AND action_type = ?",
                Long.class, targetId, actionType);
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
