package com.vetconnect.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.vetconnect.shared.location.api.DistrictDto;
import com.vetconnect.shared.location.api.LocationQueryPort;
import com.vetconnect.shared.location.api.RegionDto;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

class GeoReferenceMigrationIntegrationTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private LocationQueryPort locationQueryPort;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private TestRestTemplate restTemplate;

    @Test
    void liquibaseSeededAll14RegionsAndConsistentDistricts() {
        Integer regionCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM regions", Integer.class);
        Integer districtCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM districts", Integer.class);
        Integer orphanDistricts = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM districts d LEFT JOIN regions r ON r.id = d.region_id WHERE r.id IS NULL",
                Integer.class
        );

        assertThat(regionCount).isEqualTo(14);
        assertThat(districtCount).isEqualTo(175);
        assertThat(orphanDistricts).isZero();

        List<RegionDto> regions = locationQueryPort.findAllRegions();
        assertThat(regions)
                .extracting(RegionDto::code)
                .contains("UZ-QR", "UZ-TK", "UZ-SA", "UZ-AN", "UZ-FA");

        RegionDto tashkentCity = regions.stream()
                .filter(r -> "UZ-TK".equals(r.code()))
                .findFirst()
                .orElseThrow();

        List<DistrictDto> tashkentDistricts = locationQueryPort.findDistrictsByRegionId(tashkentCity.id());
        assertThat(tashkentDistricts).hasSize(12);
        assertThat(locationQueryPort.isDistrictInRegion(tashkentDistricts.getFirst().id(), tashkentCity.id())).isTrue();
    }

    @Test
    void locationEndpointsReturnWrappedReferenceData() {
        ResponseEntity<Map> regionsResponse = restTemplate.getForEntity("/api/v1/locations/regions", Map.class);
        assertThat(regionsResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(regionsResponse.getBody()).containsEntry("success", true);

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> regions = (List<Map<String, Object>>) regionsResponse.getBody().get("data");
        assertThat(regions).hasSize(14);

        String firstRegionId = (String) regions.getFirst().get("id");
        ResponseEntity<Map> districtsResponse = restTemplate.getForEntity(
                "/api/v1/locations/regions/" + firstRegionId + "/districts",
                Map.class
        );
        assertThat(districtsResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(districtsResponse.getBody()).containsEntry("success", true);
    }
}
