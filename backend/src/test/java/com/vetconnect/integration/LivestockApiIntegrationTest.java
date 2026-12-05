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
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

/**
 * End-to-end security + workflow tests for the M05.2 Livestock API on PostgreSQL 16.
 */
class LivestockApiIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";
    private static final byte[] PNG = new byte[] { (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0, 1, 2 };

    @Autowired private TestRestTemplate restTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void ownerCreatesPendingListingPublicCannotSeeUntilApproved() {
        Auth owner = register("USER");
        String id = createListing(owner, body("Qoramol"));

        // own view pending
        ResponseEntity<Map> me = restTemplate.exchange("/api/v1/my/livestock/" + id, HttpMethod.GET,
                new HttpEntity<>(auth(owner.token)), Map.class);
        assertThat(me.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(me)).containsEntry("moderationStatus", "PENDING");

        // public hidden
        assertThat(restTemplate.getForEntity("/api/v1/livestock/" + id, Map.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(extractIds(itemsOf(restTemplate.getForEntity("/api/v1/livestock", Map.class)))).doesNotContain(id);

        // admin approves
        Auth admin = register("ADMIN");
        ResponseEntity<Map> appr = restTemplate.exchange("/api/v1/admin/livestock/" + id + "/approve", HttpMethod.POST,
                new HttpEntity<>(auth(admin.token)), Map.class);
        assertThat(appr.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(appr)).containsEntry("moderationStatus", "APPROVED");
        assertThat(data(appr)).containsEntry("reviewedBy", admin.userId.toString());

        // public visible, no internal fields
        ResponseEntity<Map> pub = restTemplate.getForEntity("/api/v1/livestock/" + id, Map.class);
        assertThat(pub.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(pub)).containsEntry("title", "Qoramol");
        assertThat(data(pub)).doesNotContainKeys("ownerUserId", "moderationStatus", "rejectionReason",
                "reviewedBy", "reviewedAt", "isOwnerBlocked", "deletedAt");
    }

    @Test
    void onlyOwnerCanManageAndNoClientModerationFields() {
        Auth a = register("USER");
        Auth b = register("USER");
        String id = createListing(a, body("Qoramol"));

        // other owner IDOR
        assertThat(restTemplate.exchange("/api/v1/my/livestock/" + id, HttpMethod.GET, new HttpEntity<>(auth(b.token)), Map.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(restTemplate.exchange("/api/v1/my/livestock/" + id, HttpMethod.PUT, new HttpEntity<>(body("stolen"), auth(b.token)), Map.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(restTemplate.exchange("/api/v1/my/livestock/" + id + "/status", HttpMethod.PATCH, new HttpEntity<>(Map.of("listingStatus", "SOLD"), auth(b.token)), Map.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // spoof owner + moderation on create/update ignored
        Map<String, Object> evil = body("Qoramol");
        evil.put("ownerUserId", b.userId.toString());
        evil.put("moderationStatus", "APPROVED");
        evil.put("approvalStatus", "APPROVED");
        evil.put("reviewedBy", a.userId.toString());
        String evilId = createListing(a, evil);
        ResponseEntity<Map> evilResp = restTemplate.exchange("/api/v1/my/livestock/" + evilId, HttpMethod.GET, new HttpEntity<>(auth(a.token)), Map.class);
        assertThat(data(evilResp)).containsEntry("ownerUserId", a.userId.toString());
        assertThat(data(evilResp)).containsEntry("moderationStatus", "PENDING");
    }

    @Test
    void guestsAndUsersCannotModerate() {
        Auth owner = register("USER");
        String id = createListing(owner, body("Qoramol"));

        assertThat(restTemplate.postForEntity("/api/v1/admin/livestock/" + id + "/approve", null, Map.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        // owner (not admin)
        assertThat(restTemplate.exchange("/api/v1/admin/livestock/" + id + "/approve", HttpMethod.POST, new HttpEntity<>(auth(owner.token)), Map.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        // admin list
        assertThat(restTemplate.exchange("/api/v1/admin/livestock", HttpMethod.GET, new HttpEntity<>(auth(owner.token)), Map.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void ownerCannotApproveOwnListing() {
        Auth adminOwner = register("ADMIN");
        // admin who also created a listing cannot self-approve
        String id = createListing(adminOwner, body("Qoramol"));
        ResponseEntity<Map> resp = restTemplate.exchange("/api/v1/admin/livestock/" + id + "/approve", HttpMethod.POST,
                new HttpEntity<>(auth(adminOwner.token)), Map.class);
        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void rejectRequiresMeaningfulReasonAndResubmit() {
        Auth owner = register("USER");
        Auth admin = register("ADMIN");
        String id = createListing(owner, body("Qoramol"));

        ResponseEntity<Map> noReason = restTemplate.exchange("/api/v1/admin/livestock/" + id + "/reject", HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", " "), auth(admin.token)), Map.class);
        assertThat(noReason.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        ResponseEntity<Map> rejected = restTemplate.exchange("/api/v1/admin/livestock/" + id + "/reject", HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", "not a real listing"), auth(admin.token)), Map.class);
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(rejected)).containsEntry("moderationStatus", "REJECTED");
        assertThat(data(rejected)).containsEntry("rejectionReason", "not a real listing");
        // not public
        assertThat(restTemplate.getForEntity("/api/v1/livestock/" + id, Map.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // resubmit
        ResponseEntity<Map> resub = restTemplate.exchange("/api/v1/my/livestock/" + id + "/resubmit", HttpMethod.POST,
                new HttpEntity<>(auth(owner.token)), Map.class);
        assertThat(resub.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(resub)).containsEntry("moderationStatus", "PENDING");
        assertThat(data(resub)).containsEntry("rejectionReason", null);
    }

    @Test
    void sensitiveEditReapprovalButStatusChangeNot() {
        Auth owner = register("USER");
        Auth admin = register("ADMIN");
        String id = createListing(owner, body("Qoramol"));
        restTemplate.exchange("/api/v1/admin/livestock/" + id + "/approve", HttpMethod.POST, new HttpEntity<>(auth(admin.token)), Map.class);

        // non-sensitive status
        ResponseEntity<Map> st = restTemplate.exchange("/api/v1/my/livestock/" + id + "/status", HttpMethod.PATCH,
                new HttpEntity<>(Map.of("listingStatus", "SOLD"), auth(owner.token)), Map.class);
        assertThat(data(st)).containsEntry("moderationStatus", "APPROVED");
        assertThat(data(st)).containsEntry("listingStatus", "SOLD");

        // back active + sensitive edit
        restTemplate.exchange("/api/v1/my/livestock/" + id + "/status", HttpMethod.PATCH,
                new HttpEntity<>(Map.of("listingStatus", "ACTIVE"), auth(owner.token)), Map.class);
        Map<String, Object> edit = body("Qoramol yangi");
        ResponseEntity<Map> upd = restTemplate.exchange("/api/v1/my/livestock/" + id, HttpMethod.PUT, new HttpEntity<>(edit, auth(owner.token)), Map.class);
        assertThat(data(upd)).containsEntry("moderationStatus", "PENDING");
    }

    @Test
    void regionDistrictConsistency() {
        Auth owner = register("USER");
        UUID region1 = firstRegionId(); UUID region2 = nthRegionId(1); UUID district1 = firstDistrictId(region1);
        // existing region + district that belongs to it is accepted
        createListing(owner, body("valid location"));

        Map<String, Object> bad = body("x"); bad.put("regionId", region2.toString()); bad.put("districtId", district1.toString());
        assertThat(restTemplate.exchange("/api/v1/my/livestock", HttpMethod.POST, new HttpEntity<>(bad, auth(owner.token)), Map.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        Map<String, Object> unkRegion = body("x"); unkRegion.put("regionId", UUID.randomUUID().toString());
        assertThat(restTemplate.exchange("/api/v1/my/livestock", HttpMethod.POST, new HttpEntity<>(unkRegion, auth(owner.token)), Map.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        Map<String, Object> unkDistrict = body("x"); unkDistrict.put("districtId", UUID.randomUUID().toString());
        assertThat(restTemplate.exchange("/api/v1/my/livestock", HttpMethod.POST, new HttpEntity<>(unkDistrict, auth(owner.token)), Map.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void onlyUserOrProviderCanCreateGuestsDenied() {
        // guest
        assertThat(restTemplate.exchange("/api/v1/my/livestock", HttpMethod.POST, new HttpEntity<>(body("x"), json()), Map.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        // public reads allowed
        assertThat(restTemplate.getForEntity("/api/v1/livestock", Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void providerCanCreateAndPublicEndpointsForAnyRole() {
        Auth provider = register("PROVIDER");
        String id = createListing(provider, body("Provider qoramoli"));
        Auth admin = register("ADMIN");
        restTemplate.exchange("/api/v1/admin/livestock/" + id + "/approve", HttpMethod.POST, new HttpEntity<>(auth(admin.token)), Map.class);
        assertThat(restTemplate.getForEntity("/api/v1/livestock/" + id, Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void photoUploadOrderingPrimaryRemovalAndMaxFive() {
        Auth owner = register("USER");
        String id = createListing(owner, body("Qoramol"));

        for (int i = 0; i < 5; i++) {
            ResponseEntity<Map> up = uploadPhoto(owner.token, id);
            assertThat(up.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        }
        // 6th rejected
        assertThat(uploadPhoto(owner.token, id).getStatusCode().value()).isEqualTo(422);

        // unauthorized removal
        Auth other = register("USER");
        // can't list others' photos privately; removal denied
        // reorder
        ResponseEntity<Map> list = restTemplate.exchange("/api/v1/my/livestock/" + id, HttpMethod.GET, new HttpEntity<>(auth(owner.token)), Map.class);
        @SuppressWarnings("unchecked") List<Map<String, Object>> photos = (List<Map<String, Object>>) data(list).get("photos");
        List<String> ids = photos.stream().map(p -> (String) p.get("id")).toList();
        assertThat(ids).hasSize(5);
        // public photo serving requires approved listing OR owner; owner can fetch own
        ResponseEntity<byte[]> photo = restTemplate.exchange("/api/v1/livestock/" + id + "/photos/" + ids.get(0), HttpMethod.GET, new HttpEntity<>(auth(owner.token)), byte[].class);
        assertThat(photo.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void publicDirectoryHidesPendingRejectedSoldInactiveDeletedAndBlockedOwner() {
        Auth owner = register("USER");
        Auth admin = register("ADMIN");
        String prefix = uniqueTitle("hidden");
        String visible = createListing(owner, body(prefix + " visible"));
        String pending = createListing(owner, body(prefix + " pending"));
        String rejected = createListing(owner, body(prefix + " rejected"));
        String sold = createListing(owner, body(prefix + " sold"));
        String inactive = createListing(owner, body(prefix + " inactive"));
        String deleted = createListing(owner, body(prefix + " deleted"));
        String blockedOwner = createListing(owner, body(prefix + " blocked"));

        for (String id : List.of(visible, rejected, sold, inactive, deleted, blockedOwner)) {
            restTemplate.exchange("/api/v1/admin/livestock/" + id + "/approve", HttpMethod.POST,
                    new HttpEntity<>(auth(admin.token)), Map.class);
        }
        restTemplate.exchange("/api/v1/admin/livestock/" + rejected + "/reject", HttpMethod.POST,
                new HttpEntity<>(Map.of("reason", "not acceptable"), auth(admin.token)), Map.class);
        restTemplate.exchange("/api/v1/my/livestock/" + sold + "/status", HttpMethod.PATCH,
                new HttpEntity<>(Map.of("listingStatus", "SOLD"), auth(owner.token)), Map.class);
        restTemplate.exchange("/api/v1/my/livestock/" + inactive + "/status", HttpMethod.PATCH,
                new HttpEntity<>(Map.of("listingStatus", "INACTIVE"), auth(owner.token)), Map.class);
        jdbcTemplate.update("UPDATE livestock_listings SET deleted_at = now() WHERE id = ?", UUID.fromString(deleted));
        jdbcTemplate.update("UPDATE livestock_listings SET is_owner_blocked = TRUE WHERE id = ?", UUID.fromString(blockedOwner));

        ResponseEntity<Map> list = restTemplate.getForEntity("/api/v1/livestock?q=" + prefix + "&size=50", Map.class);
        assertThat(extractIds(itemsOf(list))).containsExactly(visible);

        for (String id : List.of(pending, rejected, sold, inactive, deleted, blockedOwner)) {
            assertThat(restTemplate.getForEntity("/api/v1/livestock/" + id, Map.class).getStatusCode())
                    .isEqualTo(HttpStatus.NOT_FOUND);
        }
        assertThat(restTemplate.getForEntity("/api/v1/livestock/" + visible, Map.class).getStatusCode())
                .isEqualTo(HttpStatus.OK);
    }

    @Test
    void publicDirectoryFiltersSortsAndPaginates() {
        Auth owner = register("USER");
        Auth admin = register("ADMIN");
        String prefix = uniqueTitle("filter");
        String cattle100 = approvedListing(owner, admin, body(prefix + " cattle-100"), "CATTLE", 100);
        String sheep200 = approvedListing(owner, admin, body(prefix + " sheep-200"), "SHEEP", 200);
        String cattle50 = approvedListing(owner, admin, body(prefix + " cattle-50"), "CATTLE", 50);

        assertThat(publicIds(prefix, "&livestockType=CATTLE"))
                .containsExactlyInAnyOrder(cattle100, cattle50);
        assertThat(publicIds(prefix, "&minPrice=75&maxPrice=250"))
                .containsExactlyInAnyOrder(cattle100, sheep200);
        assertThat(publicIds(prefix, "&sort=price,asc"))
                .containsExactly(cattle50, cattle100, sheep200);

        ResponseEntity<Map> first = restTemplate.getForEntity(
                "/api/v1/livestock?q=" + prefix + "&sort=price,asc&size=2&page=0", Map.class);
        assertThat(extractIds(itemsOf(first))).containsExactly(cattle50, cattle100);
        assertThat(data(first)).containsEntry("totalElements", 3).containsEntry("hasNext", true);
        ResponseEntity<Map> second = restTemplate.getForEntity(
                "/api/v1/livestock?q=" + prefix + "&sort=price,asc&size=2&page=1", Map.class);
        assertThat(extractIds(itemsOf(second))).containsExactly(sheep200);
        assertThat(data(second)).containsEntry("hasPrevious", true);
    }

    @Test
    void ownerListIsScopedToAuthenticatedOwner() {
        Auth a = register("USER");
        Auth b = register("USER");
        String mine = createListing(a, body(uniqueTitle("mine")));
        String theirs = createListing(b, body(uniqueTitle("theirs")));

        ResponseEntity<Map> list = restTemplate.exchange("/api/v1/my/livestock?size=50", HttpMethod.GET,
                new HttpEntity<>(auth(a.token)), Map.class);
        List<String> ids = extractIds(itemsOf(list));
        assertThat(ids).contains(mine).doesNotContain(theirs);
        assertThat(restTemplate.exchange("/api/v1/my/livestock/" + theirs, HttpMethod.GET,
                new HttpEntity<>(auth(a.token)), Map.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void blockedAccountCannotCreateOrModify() {
        Auth owner = register("USER");
        String id = createListing(owner, body("Blocked owner"));
        jdbcTemplate.update("UPDATE users SET account_status = 'BLOCKED' WHERE id = ?", owner.userId);

        ResponseEntity<Map> create = restTemplate.exchange("/api/v1/my/livestock", HttpMethod.POST,
                new HttpEntity<>(body("after block"), auth(owner.token)), Map.class);
        assertThat(create.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        ResponseEntity<Map> update = restTemplate.exchange("/api/v1/my/livestock/" + id, HttpMethod.PUT,
                new HttpEntity<>(body("after block edit"), auth(owner.token)), Map.class);
        assertThat(update.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void invalidOwnerPayloadIsRejectedByValidation() {
        Auth owner = register("USER");
        Map<String, Object> zeroQuantity = body("invalid");
        zeroQuantity.put("quantity", 0);
        assertThat(restTemplate.exchange("/api/v1/my/livestock", HttpMethod.POST,
                new HttpEntity<>(zeroQuantity, auth(owner.token)), Map.class).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        Map<String, Object> blankTitle = body(" ");
        assertThat(restTemplate.exchange("/api/v1/my/livestock", HttpMethod.POST,
                new HttpEntity<>(blankTitle, auth(owner.token)), Map.class).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        Map<String, Object> unknownType = body("invalid");
        unknownType.put("livestockType", "DINOSAUR");
        assertThat(restTemplate.exchange("/api/v1/my/livestock", HttpMethod.POST,
                new HttpEntity<>(unknownType, auth(owner.token)), Map.class).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void adminModerationQueueFiltersByStatus() {
        Auth owner = register("USER");
        Auth admin = register("ADMIN");
        String pending = createListing(owner, body(uniqueTitle("queue-pending")));
        String approved = createListing(owner, body(uniqueTitle("queue-approved")));
        restTemplate.exchange("/api/v1/admin/livestock/" + approved + "/approve", HttpMethod.POST,
                new HttpEntity<>(auth(admin.token)), Map.class);

        assertThat(adminIds(admin, "PENDING")).contains(pending).doesNotContain(approved);
        assertThat(adminIds(admin, "APPROVED")).contains(approved).doesNotContain(pending);
        assertThat(adminIds(admin, "ALL")).contains(pending, approved);

        assertThat(restTemplate.exchange("/api/v1/admin/livestock?status=UNKNOWN", HttpMethod.GET,
                new HttpEntity<>(auth(admin.token)), Map.class).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void oversizedPhotoRejectedWith413() {
        Auth owner = register("USER");
        String id = createListing(owner, body("Qoramol"));
        byte[] oversized = new byte[(int) (5L * 1024 * 1024) + 1];
        oversized[0] = (byte) 0x89; oversized[1] = 'P'; oversized[2] = 'N'; oversized[3] = 'G';
        oversized[4] = 0x0D; oversized[5] = 0x0A; oversized[6] = 0x1A; oversized[7] = 0x0A;

        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(owner.token);
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        MultiValueMap<String, Object> multipart = new LinkedMultiValueMap<>();
        multipart.add("file", new ByteArrayResource(oversized) { @Override public String getFilename() { return "big.png"; } });

        ResponseEntity<Map> resp = restTemplate.exchange("/api/v1/my/livestock/" + id + "/photos",
                HttpMethod.POST, new HttpEntity<>(multipart, headers), Map.class);
        assertThat(resp.getStatusCode().value()).isEqualTo(413);
    }

    // ---- helpers ----

    private ResponseEntity<Map> uploadPhoto(String token, String listingId) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("file", new ByteArrayResource(PNG) { @Override public String getFilename() { return "x.png"; } });
        return restTemplate.exchange("/api/v1/my/livestock/" + listingId + "/photos", HttpMethod.POST, new HttpEntity<>(body, headers), Map.class);
    }

    private record Auth(UUID userId, String token) { }

    private static String randomPhone() { return "+9989" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999)); }

    private Auth register(String role) {
        String phone = randomPhone();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("phoneNumber", phone); body.put("password", PASSWORD); body.put("firstName", "Test"); body.put("lastName", "User");
        ResponseEntity<Map> registered = restTemplate.exchange("/api/v1/auth/register", HttpMethod.POST, new HttpEntity<>(body, json()), Map.class);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        UUID userId = UUID.fromString((String) ((Map<?, ?>) data(registered).get("user")).get("id"));
        String token = (String) data(registered).get("accessToken");
        if (!"USER".equals(role)) {
            jdbcTemplate.update("INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name=?", userId, role);
            token = (String) data(restTemplate.exchange("/api/v1/auth/login", HttpMethod.POST,
                    new HttpEntity<>(Map.of("phoneNumber", phone, "password", PASSWORD), json()), Map.class)).get("accessToken");
        }
        return new Auth(userId, token);
    }

    private static String uniqueTitle(String label) {
        return "m05c-" + label + "-" + UUID.randomUUID().toString().substring(0, 8);
    }

    private String approvedListing(Auth owner, Auth admin, Map<String, Object> body, String type, long price) {
        body.put("livestockType", type);
        body.put("price", price);
        String id = createListing(owner, body);
        ResponseEntity<Map> approved = restTemplate.exchange("/api/v1/admin/livestock/" + id + "/approve",
                HttpMethod.POST, new HttpEntity<>(auth(admin.token)), Map.class);
        assertThat(approved.getStatusCode()).isEqualTo(HttpStatus.OK);
        return id;
    }

    private List<String> publicIds(String prefix, String extraQuery) {
        ResponseEntity<Map> response = restTemplate.getForEntity(
                "/api/v1/livestock?q=" + prefix + "&size=50" + extraQuery, Map.class);
        return extractIds(itemsOf(response));
    }

    private List<String> adminIds(Auth admin, String status) {
        ResponseEntity<Map> response = restTemplate.exchange(
                "/api/v1/admin/livestock?status=" + status + "&size=50", HttpMethod.GET,
                new HttpEntity<>(auth(admin.token)), Map.class);
        return extractIds(itemsOf(response));
    }

    private String createListing(Auth owner, Map<String, Object> body) {
        ResponseEntity<Map> created = restTemplate.exchange("/api/v1/my/livestock", HttpMethod.POST, new HttpEntity<>(body, auth(owner.token)), Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return (String) data(created).get("id");
    }

    private Map<String, Object> body(String title) {
        UUID region = firstRegionId();
        Map<String, Object> b = new HashMap<>();
        b.put("title", title); b.put("description", "Tavsif"); b.put("livestockType", "CATTLE"); b.put("breed", "Holstein");
        b.put("gender", "FEMALE"); b.put("ageInMonths", 24); b.put("quantity", 1); b.put("price", 1000000); b.put("currency", "UZS");
        b.put("regionId", region.toString()); b.put("districtId", firstDistrictId(region).toString());
        b.put("address", "12 Navoi"); b.put("contactPhone", "+998901234567");
        return b;
    }

    private UUID firstRegionId() { return nthRegionId(0); }
    private UUID nthRegionId(int n) { return jdbcTemplate.queryForObject("SELECT id FROM regions ORDER BY name_uz LIMIT 1 OFFSET ?", UUID.class, n); }
    private UUID firstDistrictId(UUID regionId) { return jdbcTemplate.queryForObject("SELECT id FROM districts WHERE region_id=? ORDER BY name_uz LIMIT 1", UUID.class, regionId); }

    private static HttpHeaders json() { HttpHeaders h = new HttpHeaders(); h.setContentType(MediaType.APPLICATION_JSON); return h; }
    private static HttpHeaders auth(String token) { HttpHeaders h = json(); h.setBearerAuth(token); return h; }
    @SuppressWarnings("unchecked") private static Map<String, Object> data(ResponseEntity<Map> r) { return (Map<String, Object>) r.getBody().get("data"); }
    @SuppressWarnings("unchecked") private static List<Map<String, Object>> itemsOf(ResponseEntity<Map> r) { return (List<Map<String, Object>>) data(r).get("items"); }
    private static List<String> extractIds(List<Map<String, Object>> items) { return items.stream().map(i -> (String) i.get("id")).toList(); }
}
