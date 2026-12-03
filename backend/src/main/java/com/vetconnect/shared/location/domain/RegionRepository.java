package com.vetconnect.shared.location.domain;

import java.util.List;
import java.util.UUID;

public interface RegionRepository {

    List<Region> findAllByOrderByNameUzAsc();

    boolean existsById(UUID id);
}
