package com.vetconnect.integration;

import static com.vetconnect.integration.IdentityApiTestSupport.accessToken;
import static com.vetconnect.integration.IdentityApiTestSupport.bearer;
import static com.vetconnect.integration.IdentityApiTestSupport.randomPhone;
import static com.vetconnect.integration.IdentityApiTestSupport.register;
import static org.assertj.core.api.Assertions.assertThat;

import jakarta.persistence.EntityManagerFactory;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;

/**
 * Measures JDBC statement counts for one owner page. The count must not grow
 * with the number of listings: photos are loaded in one batch and location
 * names are preloaded per distinct region instead of per listing.
 *
 * <p>Numbers come from Hibernate's real {@link Statistics}, not from a
 * estimate: the assertion compares a 2-listing page with a 6-listing page.
 * Before the batch mapping the 6-listing page issued four extra statements
 * (one photo query per listing).</p>
 */
@TestPropertySource(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
class LivestockQueryCountIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final String PASSWORD = "Password123";

    @Autowired
    private ApiTestClient restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private EntityManagerFactory entityManagerFactory;

    private Statistics statistics;
    private UUID regionId;
    private UUID districtId;

    @BeforeEach
    void setUp() {
        statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);
        regionId = jdbcTemplate.queryForObject(
                "SELECT id FROM regions ORDER BY name_uz LIMIT 1", UUID.class);
        districtId = jdbcTemplate.queryForObject(
                "SELECT id FROM districts WHERE region_id = ? ORDER BY name_uz LIMIT 1",
                UUID.class,
                regionId);
    }

    @Test
    void ownerPageStatementCountDoesNotGrowWithListingCount() {
        String phone = randomPhone();
        ResponseEntity<Map> registered = register(
                restTemplate, phone, PASSWORD, "Query", "Count", null);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String token = accessToken(registered);

        createListing(token, "first");
        createListing(token, "second");
        long twoListings = statementsForOwnerPage(token);

        for (int i = 3; i <= 6; i++) {
            createListing(token, "listing-" + i);
        }
        long sixListings = statementsForOwnerPage(token);

        System.out.printf(
                "N+1 measurement (owner page, Hibernate Statistics): 2 listings=%d statements, "
                        + "6 listings=%d statements%n",
                twoListings, sixListings);

        // Batching makes the page cost independent of the number of rows.
        assertThat(sixListings)
                .as("2 listings: %d statements, 6 listings: %d statements",
                        twoListings, sixListings)
                .isLessThanOrEqualTo(twoListings + 1);
        assertThat(sixListings).isLessThanOrEqualTo(10);
    }

    private long statementsForOwnerPage(String token) {
        statistics.clear();
        ResponseEntity<Map> response = restTemplate.exchange(
                "/api/v1/my/livestock?size=50",
                HttpMethod.GET,
                new HttpEntity<>(bearer(token)),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return statistics.getPrepareStatementCount();
    }

    private void createListing(String token, String title) {
        Map<String, Object> body = new HashMap<>();
        body.put("title", title + "-" + UUID.randomUUID().toString().substring(0, 8));
        body.put("description", "Query count fixture");
        body.put("livestockType", "CATTLE");
        body.put("breed", "Holstein");
        body.put("gender", "FEMALE");
        body.put("ageInMonths", 24);
        body.put("quantity", 1);
        body.put("price", 1_000_000);
        body.put("currency", "UZS");
        body.put("regionId", regionId.toString());
        body.put("districtId", districtId.toString());
        body.put("address", "12 Navoi");
        body.put("contactPhone", "+998901234567");

        ResponseEntity<Map> created = restTemplate.exchange(
                "/api/v1/my/livestock",
                HttpMethod.POST,
                new HttpEntity<>(body, bearer(token)),
                Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }
}
