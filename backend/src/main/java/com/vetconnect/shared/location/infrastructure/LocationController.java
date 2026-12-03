package com.vetconnect.shared.location.infrastructure;

import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.location.api.DistrictDto;
import com.vetconnect.shared.location.api.LocationQueryPort;
import com.vetconnect.shared.location.api.RegionDto;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public read-only endpoints for Uzbekistan administrative reference data.
 */
@RestController
@RequestMapping("/api/v1/locations")
public class LocationController {

    private final LocationQueryPort locationQueryPort;

    public LocationController(LocationQueryPort locationQueryPort) {
        this.locationQueryPort = locationQueryPort;
    }

    @GetMapping("/regions")
    public ApiResponse<List<RegionDto>> getRegions() {
        return ApiResponse.ok(locationQueryPort.findAllRegions());
    }

    @GetMapping("/regions/{regionId}/districts")
    public ApiResponse<List<DistrictDto>> getDistrictsByRegion(@PathVariable UUID regionId) {
        return ApiResponse.ok(locationQueryPort.findDistrictsByRegionId(regionId));
    }
}
