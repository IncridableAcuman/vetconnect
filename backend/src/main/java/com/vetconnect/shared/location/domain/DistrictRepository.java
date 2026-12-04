package com.vetconnect.shared.location.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DistrictRepository {

    List<District> findAllByRegionIdOrderByNameUzAsc(UUID regionId);

    Optional<District> findById(UUID id);

    boolean existsByIdAndRegionId(UUID id, UUID regionId);
}
