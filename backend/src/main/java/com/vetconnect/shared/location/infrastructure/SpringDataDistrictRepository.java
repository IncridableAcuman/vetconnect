package com.vetconnect.shared.location.infrastructure;

import com.vetconnect.shared.location.domain.District;
import com.vetconnect.shared.location.domain.DistrictRepository;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SpringDataDistrictRepository extends JpaRepository<District, UUID>, DistrictRepository {
}
