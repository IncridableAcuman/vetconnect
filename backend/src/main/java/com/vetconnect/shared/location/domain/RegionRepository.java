package com.vetconnect.shared.location.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RegionRepository {

    List<Region> findAllByOrderByNameUzAsc();

    Optional<Region> findById(UUID id);

    boolean existsById(UUID id);
}
