package com.vetconnect.shared.location.domain;

import java.util.List;
import java.util.UUID;

public interface DistrictRepository {

    List<District> findAllByRegionIdOrderByNameUzAsc(UUID regionId);

    boolean existsByIdAndRegionId(UUID id, UUID regionId);
}
