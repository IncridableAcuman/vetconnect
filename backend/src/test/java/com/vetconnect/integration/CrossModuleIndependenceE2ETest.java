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
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * M06.6 cross-module independence E2E (spec §6.1–§6.5): provider-application
 * approval grants the additive PROVIDER role but moderates nothing by itself;
 * veterinary rejection does not revoke the role or affect pharmacy/livestock
 * moderation; pharmacy approval is independent of veterinary state; and a
 * plain USER with no provider application can have a livestock listing
 * approved without gaining any provider role.
 */
class CrossModuleIndependenceE2ETest extends AbstractPostgresIntegrationTest {

    private record Session(UUID userId, String phone, String accessToken, String refreshCookie) {
    }

    private static final String PASSWORD = "Password123";
    private static final String ADMIN_PASSWORD = "AdminPassword1";

    @Autowired private TestRestTemplate restTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;

    @Test
    void providerApplicationApprovalModeratesNothingAndVetRejectionKeepsRoleAndPharmacyIndependent() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Independent", "Provider", null);
        UUID userId = userId(registered);
        Session user = new Session(userId, phone, accessToken(registered), null);
        Session admin = registerWithRole("ADMIN", ADMIN_PASSWORD);

        // Real provider-application workflow over HTTP.
        ResponseEntity<Map> application = restTemplate.postForEntity(
                "/api/v1/users/me/provider-applications",
                new HttpEntity<>(body(
                        "businessName", "Independent Vet LLC",
                        "businessType", "CLINIC",
                        "description", "Cross-module independence application",
                        "phone", phone,
                        "address", "1 Independence street"),
                        bearer(user.accessToken())),
                Map.class);
        assertThat(application.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        UUID applicationId = UUID.fromString(String.valueOf(data(application).get("id")));

        ResponseEntity<Map> approved = post(
                "/api/v1/admin/identity/provider-applications/" + applicationId + "/approve",
                admin, Map.of());
        assertThat(approved.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(data(approved).get("status")).isEqualTo("APPROVED");

        // Additive role grant: USER retained, PROVIDER added.
        Session provider = loginSession(phone, PASSWORD);
        assertThat(rolesOf(provider)).containsExactlyInAnyOrder("USER", "PROVIDER");

        // Approval created/moderated no veterinary profile and no pharmacy branch.
        ResponseEntity<Map> myProfile = restTemplate.exchange(
                "/api/v1/provider/veterinary-profile/me", HttpMethod.GET,
                new HttpEntity<>(bearer(provider.accessToken())), Map.class);
        assertThat(myProfile.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        ResponseEntity<Map> myBranches = restTemplate.exchange(
                "/api/v1/provider/pharmacies", HttpMethod.GET,
                new HttpEntity<>(bearer(provider.accessToken())), Map.class);
        assertThat(myBranches.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(((List<?>) data(myBranches).get("items"))).isEmpty();

        // Both module resources start PENDING despite the approved application.
        UUID vetId = createVetProfile(provider);
        UUID branchId = createBranch(provider, "Independent Pharmacy " + UUID.randomUUID());
        assertThat(publicStatus("/api/v1/veterinarians/", vetId)).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(publicStatus("/api/v1/pharmacies/", branchId)).isEqualTo(HttpStatus.NOT_FOUND);

        // Rejecting the veterinary profile revokes nothing and touches nothing else.
        ResponseEntity<Map> rejected = post(
                "/api/v1/admin/veterinarians/" + vetId + "/reject", admin,
                Map.of("reason", "Incomplete license documents"));
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(rolesOf(loginSession(phone, PASSWORD)))
                .containsExactlyInAnyOrder("USER", "PROVIDER");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT approval_status FROM pharmacy_branches WHERE id = ?",
                String.class, branchId)).isEqualTo("PENDING");

        // Pharmacy approval is independent: branch becomes public while the
        // veterinary profile stays rejected and hidden.
        ResponseEntity<Map> branchApproved = post(
                "/api/v1/admin/pharmacies/" + branchId + "/approve", admin, Map.of());
        assertThat(branchApproved.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(publicStatus("/api/v1/pharmacies/", branchId)).isEqualTo(HttpStatus.OK);
        assertThat(publicStatus("/api/v1/veterinarians/", vetId)).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void livestockApprovalIsIndependentOfProviderApplicationStatus() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Plain", "Seller", null);
        UUID userId = userId(registered);
        Session plain = new Session(userId, phone, accessToken(registered), null);
        Session admin = registerWithRole("ADMIN", ADMIN_PASSWORD);

        assertThat(count("SELECT COUNT(*) FROM provider_applications WHERE user_id = ?", userId))
                .isZero();
        assertThat(rolesOf(plain)).containsExactly("USER");

        UUID listingId = createListing(plain, "Independent livestock " + UUID.randomUUID());
        ResponseEntity<Map> approved = post(
                "/api/v1/admin/livestock/" + listingId + "/approve", admin, Map.of());
        assertThat(approved.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(publicStatus("/api/v1/livestock/", listingId)).isEqualTo(HttpStatus.OK);

        // Listing approval neither requires nor grants provider status.
        assertThat(rolesOf(loginSession(phone, PASSWORD))).containsExactly("USER");
        assertThat(count("SELECT COUNT(*) FROM provider_applications WHERE user_id = ?", userId))
                .isZero();
        assertThat(count(
                "SELECT COUNT(*) FROM user_roles ur JOIN roles r ON r.id = ur.role_id "
                        + "WHERE ur.user_id = ? AND r.name = 'PROVIDER'", userId))
                .isZero();
    }

    // ------------------------------------------------------------ helpers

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
                restTemplate, phone, password, "Independent", role, null);
        UUID id = userId(registered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = ?",
                id, role);
        return loginSessionWithId(id, phone, password);
    }

    private Session loginSession(String phone, String password) {
        ResponseEntity<Map> loggedIn = login(restTemplate, phone, password);
        return new Session(userId(loggedIn), phone, accessToken(loggedIn), null);
    }

    private Session loginSessionWithId(UUID id, String phone, String password) {
        return new Session(id, phone, accessToken(login(restTemplate, phone, password)), null);
    }

    @SuppressWarnings("unchecked")
    private List<String> rolesOf(Session session) {
        ResponseEntity<Map> me = restTemplate.exchange(
                "/api/v1/users/me", HttpMethod.GET,
                new HttpEntity<>(bearer(session.accessToken())), Map.class);
        assertThat(me.getStatusCode()).isEqualTo(HttpStatus.OK);
        Object roles = data(me).get("roles");
        return roles instanceof List<?> list
                ? list.stream().map(String::valueOf).toList()
                : List.of();
    }

    private UUID createVetProfile(Session provider) {
        UUID regionId = firstRegion();
        UUID districtId = firstDistrict(regionId);
        ResponseEntity<Map> created = restTemplate.postForEntity(
                "/api/v1/provider/veterinary-profile",
                new HttpEntity<>(body(
                        "firstName", "Independent",
                        "lastName", "Doctor",
                        "professionalTitle", "Dr. vet. med.",
                        "specialization", "Cattle",
                        "experienceYears", 6,
                        "education", "Veterinary institute",
                        "description", "Independence profile",
                        "phone", "+998901112299",
                        "regionId", regionId.toString(),
                        "districtId", districtId.toString(),
                        "address", "8 Independence street"),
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
                        "description", "Independence branch",
                        "phone", "+998901112200",
                        "regionId", regionId.toString(),
                        "districtId", districtId.toString(),
                        "address", "9 Independence street",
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
                        "breed", "Angus",
                        "ageInMonths", 18,
                        "quantity", 4,
                        "price", 1000000,
                        "currency", "UZS",
                        "description", "Independence listing",
                        "regionId", regionId.toString(),
                        "districtId", districtId.toString(),
                        "address", "10 Independence street",
                        "contactPhone", "+998901112211",
                        "gender", "FEMALE"),
                        bearer(owner.accessToken())),
                Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return UUID.fromString(String.valueOf(data(created).get("id")));
    }

    private HttpStatusCode publicStatus(String prefix, UUID id) {
        return restTemplate.exchange(
                prefix + id, HttpMethod.GET, null, Map.class).getStatusCode();
    }

    private ResponseEntity<Map> post(String url, Session session, Map<String, Object> body) {
        return restTemplate.exchange(
                url, HttpMethod.POST,
                new HttpEntity<>(body, bearer(session.accessToken())), Map.class);
    }

    private long count(String sql, Object... args) {
        Long result = jdbcTemplate.queryForObject(sql, Long.class, args);
        return result == null ? 0L : result;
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
