package com.vetconnect.shared.location.infrastructure;

import com.vetconnect.shared.location.domain.Region;
import com.vetconnect.shared.location.domain.RegionRepository;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SpringDataRegionRepository extends JpaRepository<Region, UUID>, RegionRepository {
}
