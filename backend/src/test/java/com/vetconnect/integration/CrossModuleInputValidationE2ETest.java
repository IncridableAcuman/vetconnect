package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.login;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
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
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * M06.6 cross-module input-validation and error-shape E2E (spec §5): malformed
 * UUIDs, invalid moderation status filters and invalid enum filters are 400;
 * public pagination is clamped (never an error) and unsupported public sorts
 * fall back to the whitelisted default ordering by contract; oversized text
 * is rejected without side effects; error bodies never leak stack traces or
 * framework internals. Admin-queue/activity invalid sorts are 400 by their
 * own contracts and are covered by the admin suites.
 */
class CrossModuleInputValidationE2ETest extends AbstractPostgresIntegrationTest {

    private record Session(UUID userId, String phone, String accessToken, String refreshCookie) {
    }

    private static final String PASSWORD = "Password123";
    private static final String ADMIN_PASSWORD = "AdminPassword1";

    @Autowired private TestRestTemplate restTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void malformedUuidsReturn400AcrossPublicModules() {
        assertThat(get("/api/v1/veterinarians/not-a-uuid").getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(get("/api/v1/pharmacies/not-a-uuid").getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        ResponseEntity<Map> livestock = get("/api/v1/livestock/not-a-uuid");
        assertThat(livestock.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(codeOf(livestock)).isEqualTo("INVALID_PARAMETER");

        // Malformed photo id on an otherwise valid listing id is also a 400.
        Session owner = registerPlainUser();
        UUID listingId = createListing(owner);
        assertThat(get("/api/v1/livestock/" + listingId + "/photos/not-a-uuid").getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void invalidModerationStatusFiltersReturn400() {
        Session admin = registerWithRole("ADMIN", ADMIN_PASSWORD);

        ResponseEntity<Map> vet = getAs("/api/v1/admin/veterinarians?status=BOGUS", admin);
        assertThat(vet.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(codeOf(vet)).isEqualTo("INVALID_PARAMETER");

        ResponseEntity<Map> pharmacy = getAs("/api/v1/admin/pharmacies?status=BOGUS", admin);
        assertThat(pharmacy.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        // Per-module contract: pharmacy queue reports VALIDATION_ERROR here,
        // veterinary queue reports INVALID_PARAMETER (asserted above).
        assertThat(codeOf(pharmacy)).isEqualTo("VALIDATION_ERROR");
    }

    @Test
    void invalidEnumFiltersReturn400() {
        assertThat(get("/api/v1/livestock?livestockType=DINOSAUR").getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(get("/api/v1/livestock?gender=UNKNOWN_GENDER").getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(get("/api/v1/livestock?regionId=not-a-uuid").getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void publicPaginationIsClampedRatherThanRejected() {
        Map<String, Object> vetNegative = data(get("/api/v1/veterinarians?page=-1&size=0"));
        assertThat(vetNegative.get("page")).isEqualTo(0);
        assertThat(vetNegative.get("size")).isEqualTo(1);

        Map<String, Object> vetOversized = data(get("/api/v1/veterinarians?size=10000"));
        assertThat(vetOversized.get("size")).isEqualTo(50);

        Map<String, Object> livestock = data(get("/api/v1/livestock?page=-5&size=9999"));
        assertThat(livestock.get("page")).isEqualTo(0);
        assertThat(livestock.get("size")).isEqualTo(50);

        Map<String, Object> pharmacy = data(get("/api/v1/pharmacies?page=-2&size=10000"));
        assertThat(pharmacy.get("page")).isEqualTo(0);
        assertThat(pharmacy.get("size")).isEqualTo(50);
    }

    @Test
    void unsupportedPublicSortsFallBackToWhitelistedDefault() {
        // Public directory sorts are whitelist-with-fallback by contract:
        // unknown fields (including sensitive-looking ones) never error and
        // never reach the persistence layer; the default ordering applies.
        assertThat(get("/api/v1/veterinarians?sort=password,desc").getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(get("/api/v1/pharmacies?sort=providerUserId,asc").getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(get("/api/v1/livestock?sort=ownerUserId,desc").getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(get("/api/v1/livestock?sort=price,asc").getStatusCode())
                .isEqualTo(HttpStatus.OK);
    }

    @Test
    void oversizedTextIsRejectedWithoutSideEffects() {
        Session owner = registerPlainUser();
        UUID regionId = firstRegion();
        UUID districtId = firstDistrict(regionId);

        ResponseEntity<Map> oversizedTitle = restTemplate.postForEntity(
                "/api/v1/my/livestock",
                new HttpEntity<>(body(
                        "title", "T".repeat(161),
                        "livestockType", "CATTLE",
                        "breed", "Holstein",
                        "ageInMonths", 24,
                        "quantity", 3,
                        "price", 1000000,
                        "currency", "UZS",
                        "description", "Oversized title listing",
                        "regionId", regionId.toString(),
                        "districtId", districtId.toString(),
                        "address", "3 Oversized street",
                        "contactPhone", "+998901112255",
                        "gender", "FEMALE"),
                        bearer(owner.accessToken())),
                Map.class);
        assertThat(oversizedTitle.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(codeOf(oversizedTitle)).isEqualTo("VALIDATION_ERROR");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM livestock_listings WHERE owner_user_id = ?",
                Long.class, owner.userId())).isZero();

        // Oversized block reason: 400, account untouched, no audit row.
        Session admin = registerWithRole("ADMIN", ADMIN_PASSWORD);
        Session target = registerPlainUser();
        ResponseEntity<Map> oversizedReason = post(
                "/api/v1/admin/users/" + target.userId() + "/block", admin,
                Map.of("reason", "x".repeat(2001)));
        assertThat(oversizedReason.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT account_status FROM users WHERE id = ?",
                String.class, target.userId())).isEqualTo("ACTIVE");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM moderation_actions WHERE target_id = ?",
                Long.class, target.userId())).isZero();
    }

    @Test
    void errorResponsesNeverLeakStackTracesOrFrameworkInternals() {
        Session user = registerPlainUser();

        assertNoLeak(getRaw("/api/v1/users/me"));
        assertNoLeak(getRawAs("/api/v1/admin/users", user));
        assertNoLeak(getRaw("/api/v1/veterinarians/" + UUID.randomUUID()));
        assertNoLeak(getRaw("/api/v1/livestock/not-a-uuid"));
        assertNoLeak(getRaw("/api/v1/livestock?livestockType=DINOSAUR"));

        String duplicatePhone = user.phone();
        ResponseEntity<String> duplicate = restTemplate.postForEntity(
                "/api/v1/auth/register", Map.of(
                        "phoneNumber", duplicatePhone,
                        "password", PASSWORD,
                        "firstName", "Duplicate",
                        "lastName", "Phone",
                        "email", ""), String.class);
        assertThat(duplicate.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertNoLeak(duplicate);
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

    private void assertNoLeak(ResponseEntity<String> response) {
        assertThat(response.getBody())
                .as("error body for %s", response.getStatusCode())
                .doesNotContain("stackTrace")
                .doesNotContain("java.lang.")
                .doesNotContain("org.springframework")
                .doesNotContain("at com.vetconnect")
                .doesNotContain("Exception");
    }

    private ResponseEntity<Map> get(String url) {
        return restTemplate.exchange(url, HttpMethod.GET, null, Map.class);
    }

    private ResponseEntity<String> getRaw(String url) {
        return restTemplate.exchange(url, HttpMethod.GET, null, String.class);
    }

    private ResponseEntity<String> getRawAs(String url, Session session) {
        return restTemplate.exchange(
                url, HttpMethod.GET,
                new HttpEntity<>(bearer(session.accessToken())), String.class);
    }

    private ResponseEntity<Map> getAs(String url, Session session) {
        return restTemplate.exchange(
                url, HttpMethod.GET,
                new HttpEntity<>(bearer(session.accessToken())), Map.class);
    }

    private ResponseEntity<Map> post(String url, Session session, Map<String, Object> body) {
        return restTemplate.exchange(
                url, HttpMethod.POST,
                new HttpEntity<>(body, bearer(session.accessToken())), Map.class);
    }

    private Session registerPlainUser() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Validation", "User", null);
        return new Session(userId(registered), phone, accessToken(registered), null);
    }

    private Session registerWithRole(String role, String password) {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, password, "Validation", role, null);
        UUID id = userId(registered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?",
                id, role);
        return new Session(id, phone,
                accessToken(login(restTemplate, phone, password)), null);
    }

    private UUID createListing(Session owner) {
        UUID regionId = firstRegion();
        UUID districtId = firstDistrict(regionId);
        ResponseEntity<Map> created = restTemplate.postForEntity(
                "/api/v1/my/livestock",
                new HttpEntity<>(body(
                        "title", "Validation listing " + UUID.randomUUID(),
                        "livestockType", "CATTLE",
                        "breed", "Holstein",
                        "ageInMonths", 24,
                        "quantity", 3,
                        "price", 1000000,
                        "currency", "UZS",
                        "description", "Input validation listing",
                        "regionId", regionId.toString(),
                        "districtId", districtId.toString(),
                        "address", "3 Validation street",
                        "contactPhone", "+998901112255",
                        "gender", "FEMALE"),
                        bearer(owner.accessToken())),
                Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString(String.valueOf(data(created).get("id")));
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
