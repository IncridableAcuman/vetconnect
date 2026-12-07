package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * M06.2A admin user read API: authorization, pagination, whitelisted sort,
 * search (including phone normalization and literal wildcards), filters, detail
 * and secret-free payloads on PostgreSQL 16.
 */
class AdminUserReadApiIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";
    private static final String USERS_PATH = "/api/v1/admin/users";

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void adminListsUsersWithPaginationAndWhitelistedSort() {
        String token = uniqueToken();
        String adminToken = adminToken();

        insertUser("Ccc" + token, token, randomPhone(), null, "ACTIVE");
        insertUser("Aaa" + token, token, randomPhone(), null, "ACTIVE");
        insertUser("Bbb" + token, token, randomPhone(), null, "ACTIVE");

        ResponseEntity<Map> firstPage = list(adminToken, params(
                "q", token, "page", "0", "size", "2", "sort", "firstName,asc"));
        assertThat(firstPage.getStatusCode()).isEqualTo(HttpStatus.OK);

        Map<String, Object> data = IdentityApiTestSupport.data(firstPage);
        assertThat(number(data.get("page"))).isEqualTo(0);
        assertThat(number(data.get("size"))).isEqualTo(2);
        assertThat(number(data.get("totalElements"))).isEqualTo(3);
        assertThat(number(data.get("totalPages"))).isEqualTo(2);
        assertThat(data.get("hasNext")).isEqualTo(true);
        assertThat(data.get("hasPrevious")).isEqualTo(false);

        List<Map<String, Object>> items = items(firstPage);
        assertThat(items).hasSize(2);
        assertThat(items.get(0)).containsEntry("firstName", "Aaa" + token);
        assertThat(items.get(1)).containsEntry("firstName", "Bbb" + token);
        assertThat(items.get(0).keySet()).contains(
                "id", "firstName", "lastName", "phoneNumber", "email",
                "roles", "accountStatus", "createdAt");
        assertThat(items.get(0)).doesNotContainKeys(
                "passwordHash", "password", "accessToken", "refreshToken");

        ResponseEntity<Map> secondPage = list(adminToken, params(
                "q", token, "page", "1", "size", "2", "sort", "firstName,asc"));
        assertThat(secondPage.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(items(secondPage)).hasSize(1);
        assertThat(items(secondPage).get(0)).containsEntry("firstName", "Ccc" + token);
        assertThat(IdentityApiTestSupport.data(secondPage).get("hasNext")).isEqualTo(false);
        assertThat(IdentityApiTestSupport.data(secondPage).get("hasPrevious")).isEqualTo(true);

        ResponseEntity<Map> descending = list(adminToken, params(
                "q", token, "size", "10", "sort", "firstName,desc"));
        assertThat(items(descending).get(0)).containsEntry("firstName", "Ccc" + token);
    }

    @Test
    void guestUserAndProviderAreRejected() {
        URI uri = listUri(Map.of());

        ResponseEntity<Map> guest = restTemplate.getForEntity(uri, Map.class);
        assertThat(guest.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        ResponseEntity<Map> user = restTemplate.exchange(
                uri, HttpMethod.GET, new HttpEntity<>(IdentityApiTestSupport.jsonHeaders()), Map.class);
        assertThat(user.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        String plainToken = registerToken("USER");
        ResponseEntity<Map> userResponse = restTemplate.exchange(
                uri, HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(plainToken)), Map.class);
        assertThat(userResponse.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        String providerToken = registerToken("PROVIDER");
        ResponseEntity<Map> providerResponse = restTemplate.exchange(
                uri, HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(providerToken)), Map.class);
        assertThat(providerResponse.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void roleAndStatusFiltersNarrowTheResult() {
        String token = uniqueToken();
        String adminToken = adminToken();

        UUID providerUser = insertUser("Filter", token + "Provider", randomPhone(), null,
                "ACTIVE", "PROVIDER");
        UUID blockedUser = insertUser("Filter", token + "Blocked", randomPhone(), null,
                "BLOCKED", "USER");

        List<Map<String, Object>> providerOnly = items(list(adminToken, params(
                "q", token, "role", "PROVIDER")));
        assertThat(providerOnly).extracting(item -> item.get("id"))
                .containsExactly(providerUser.toString());

        List<Map<String, Object>> blockedOnly = items(list(adminToken, params(
                "q", token, "status", "BLOCKED")));
        assertThat(blockedOnly).extracting(item -> item.get("id"))
                .containsExactly(blockedUser.toString());

        assertThat(items(list(adminToken, params(
                "q", token, "role", "PROVIDER", "status", "BLOCKED")))).isEmpty();
    }

    @Test
    void phoneSearchMatchesLocalAndInternationalFormats() {
        String adminToken = adminToken();
        int suffix = ThreadLocalRandom.current().nextInt(1_000_000, 10_000_000);
        String digits = String.valueOf(suffix);
        String phone = "+99890" + digits;
        String formatted = "+998 90 " + digits.substring(0, 3) + " " + digits.substring(3, 5)
                + " " + digits.substring(5, 7);

        UUID userId = insertUser("Phone", "SearchFixture", phone, null, "ACTIVE");

        assertThat(ids(list(adminToken, params("q", "90" + digits))))
                .containsExactly(userId.toString());
        System.out.println("DEBUG_PHONE " + phone + " formatted=" + formatted);
        System.out.println("DEBUG_FULL " + list(adminToken, params("q", phone)).getBody());
        System.out.println("DEBUG_GROUPED " + list(adminToken, params("q",
                "90 " + digits.substring(0, 3) + " " + digits.substring(3, 5)
                        + " " + digits.substring(5, 7))).getBody());
        System.out.println("DEBUG_NORM " + list(adminToken, params("q", "+998" + "90" + digits)).getBody());
        assertThat(ids(list(adminToken, params("q", formatted))))
                .containsExactly(userId.toString());
        assertThat(ids(list(adminToken, params("q", phone))))
                .containsExactly(userId.toString());
    }

    @Test
    void emailAndNameSearchAreCaseInsensitive() {
        String token = uniqueToken();
        String adminToken = adminToken();
        UUID userId = insertUser(
                "Aziza" + token,
                "Karimova" + token,
                randomPhone(),
                "Search" + token + "@Example.com",
                "ACTIVE");

        assertThat(ids(list(adminToken, params("q", ("AZIZA" + token).toUpperCase()))))
                .containsExactly(userId.toString());
        assertThat(ids(list(adminToken, params("q", "karimova" + token))))
                .containsExactly(userId.toString());
        assertThat(ids(list(adminToken, params("q", ("SEARCH" + token + "@EXAMPLE.COM")))))
                .containsExactly(userId.toString());
    }

    @Test
    void wildcardCharactersAreMatchedLiterally() {
        String token = uniqueToken();
        String adminToken = adminToken();
        String firstName = "Wildcard" + token + "XTest";

        UUID userId = insertUser(firstName, "Literal", randomPhone(), null, "ACTIVE");

        assertThat(ids(list(adminToken, params("q", firstName))))
                .containsExactly(userId.toString());
        assertThat(ids(list(adminToken, params("q", "Wildcard" + token + "%Test")))).isEmpty();
        assertThat(ids(list(adminToken, params("q", "Wildcard" + token + "_Test")))).isEmpty();
        assertThat(ids(list(adminToken, params("q", "Wildcard" + token + "\\Test")))).isEmpty();
    }

    @Test
    void invalidSortFilterAndOverlongQueryReturn400() {
        String adminToken = adminToken();

        assertThat(list(adminToken, params("sort", "passwordHash,desc")).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(list(adminToken, params("sort", "createdAt,sideways")).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(list(adminToken, params("role", "SUPERUSER")).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(list(adminToken, params("status", "DELETED")).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(list(adminToken, params("q", "x".repeat(101))).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void unknownAndMalformedUserIdsReturn404And400() {
        String adminToken = adminToken();

        ResponseEntity<Map> unknown = restTemplate.exchange(
                USERS_PATH + "/" + UUID.randomUUID(), HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(adminToken)), Map.class);
        assertThat(unknown.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat((String) IdentityApiTestSupport.error(unknown).get("code"))
                .isEqualTo("RESOURCE_NOT_FOUND");

        ResponseEntity<Map> malformed = restTemplate.exchange(
                USERS_PATH + "/not-a-uuid", HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(adminToken)), Map.class);
        assertThat(malformed.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void detailReturnsOnlyNonSensitiveFields() {
        String phone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, "Detail", "Probe",
                "detail" + uniqueToken().toLowerCase() + "@example.com");
        UUID userId = IdentityApiTestSupport.userId(registered);
        String adminToken = adminToken();

        ResponseEntity<String> raw = restTemplate.exchange(
                USERS_PATH + "/" + userId, HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(adminToken)), String.class);
        assertThat(raw.getStatusCode()).isEqualTo(HttpStatus.OK);

        String body = raw.getBody() == null ? "" : raw.getBody().toLowerCase();
        assertThat(body).doesNotContain("password", "refreshtoken", "authorization", "eyj");

        ResponseEntity<Map> response = restTemplate.exchange(
                USERS_PATH + "/" + userId, HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(adminToken)), Map.class);
        Map<String, Object> data = IdentityApiTestSupport.data(response);
        assertThat(data).containsEntry("id", userId.toString());
        assertThat(data).containsEntry("firstName", "Detail");
        assertThat(data).containsEntry("phoneNumber", phone);
        assertThat((List<Object>) data.get("roles")).contains("USER");
        assertThat(data).containsEntry("accountStatus", "ACTIVE");
        assertThat(data.keySet()).doesNotContain("passwordHash", "password");
    }

    // ---------------- helpers ----------------

    private String adminToken() {
        String phone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, "ReadApi", "Admin", null);
        UUID userId = IdentityApiTestSupport.userId(registered);
        jdbcTemplate.update(
                "INSERT INTO user_roles (user_id, role_id) "
                        + "SELECT ?, id FROM roles WHERE name = 'ADMIN'",
                userId);
        return IdentityApiTestSupport.accessToken(
                IdentityApiTestSupport.login(restTemplate, phone, PASSWORD));
    }

    /** Registers a USER and optionally grants PROVIDER, returning a bearer token. */
    private String registerToken(String extraRole) {
        String phone = IdentityApiTestSupport.randomPhone();
        ResponseEntity<Map> registered = IdentityApiTestSupport.register(
                restTemplate, phone, PASSWORD, "ReadApi", "Caller", null);
        UUID userId = IdentityApiTestSupport.userId(registered);
        if (!"USER".equals(extraRole)) {
            jdbcTemplate.update(
                    "INSERT INTO user_roles (user_id, role_id) "
                            + "SELECT ?, id FROM roles WHERE name = ?",
                    userId, extraRole);
        }
        return IdentityApiTestSupport.accessToken(
                IdentityApiTestSupport.login(restTemplate, phone, PASSWORD));
    }

    private UUID insertUser(
            String firstName,
            String lastName,
            String phone,
            String email,
            String accountStatus,
            String... roles
    ) {
        UUID id = UUID.randomUUID();
        jdbcTemplate.update(
                """
                INSERT INTO users (id, phone_number, email, password_hash, first_name,
                                   last_name, account_status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                """,
                id,
                phone,
                email,
                "$2a$12$abcdefghijklmnopqrstuvwxyz012345678901234567890123456789",
                firstName,
                lastName,
                accountStatus);
        for (String role : roles) {
            jdbcTemplate.update(
                    "INSERT INTO user_roles (user_id, role_id) "
                            + "SELECT ?, id FROM roles WHERE name = ?",
                    id, role);
        }
        return id;
    }

    private ResponseEntity<Map> list(String token, Map<String, String> params) {
        return restTemplate.exchange(
                listUri(params), HttpMethod.GET,
                new HttpEntity<>(IdentityApiTestSupport.bearer(token)), Map.class);
    }

    private URI listUri(Map<String, String> params) {
        UriComponentsBuilder builder = UriComponentsBuilder.fromPath(USERS_PATH);
        // Encode values explicitly: a literal '+' must reach the server as %2B,
        // otherwise request-parameter decoding turns it into a space.
        params.forEach((name, value) ->
                builder.queryParam(name, URLEncoder.encode(value, StandardCharsets.UTF_8)));
        return builder.build(true).toUri();
    }

    private static Map<String, String> params(String... pairs) {
        Map<String, String> values = new LinkedHashMap<>();
        for (int index = 0; index < pairs.length; index += 2) {
            values.put(pairs[index], pairs[index + 1]);
        }
        return values;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> items(ResponseEntity<Map> response) {
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return (List<Map<String, Object>>) IdentityApiTestSupport.data(response).get("items");
    }

    private List<String> ids(ResponseEntity<Map> response) {
        return items(response).stream().map(item -> (String) item.get("id")).toList();
    }

    private int number(Object value) {
        return ((Number) value).intValue();
    }

    private String uniqueToken() {
        return "M62" + ThreadLocalRandom.current().nextInt(100_000, 1_000_000);
    }

    private String randomPhone() {
        return "+9989" + ThreadLocalRandom.current().nextLong(10_000_000L, 99_999_999L);
    }
}
