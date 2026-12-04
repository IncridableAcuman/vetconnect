package com.vetconnect.shared.location.api;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Public read-only contract for querying Uzbekistan administrative regions and districts.
 */
public interface LocationQueryPort {

    List<RegionDto> findAllRegions();

    List<DistrictDto> findDistrictsByRegionId(UUID regionId);

    Optional<RegionDto> findRegionById(UUID regionId);

    Optional<DistrictDto> findDistrictById(UUID districtId);

    boolean isDistrictInRegion(UUID districtId, UUID regionId);
}
