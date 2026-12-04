package com.vetconnect.shared.location.application;

import com.vetconnect.shared.exception.ResourceNotFoundException;
import com.vetconnect.shared.location.api.DistrictDto;
import com.vetconnect.shared.location.api.LocationQueryPort;
import com.vetconnect.shared.location.api.RegionDto;
import com.vetconnect.shared.location.domain.District;
import com.vetconnect.shared.location.domain.DistrictRepository;
import com.vetconnect.shared.location.domain.Region;
import com.vetconnect.shared.location.domain.RegionRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class LocationQueryService implements LocationQueryPort {

    private final RegionRepository regionRepository;
    private final DistrictRepository districtRepository;

    public LocationQueryService(RegionRepository regionRepository, DistrictRepository districtRepository) {
        this.regionRepository = regionRepository;
        this.districtRepository = districtRepository;
    }

    @Override
    public List<RegionDto> findAllRegions() {
        return regionRepository.findAllByOrderByNameUzAsc().stream()
                .map(this::toRegionDto)
                .toList();
    }

    @Override
    public List<DistrictDto> findDistrictsByRegionId(UUID regionId) {
        if (!regionRepository.existsById(regionId)) {
            throw new ResourceNotFoundException("Region not found");
        }
        return districtRepository.findAllByRegionIdOrderByNameUzAsc(regionId).stream()
                .map(this::toDistrictDto)
                .toList();
    }

    @Override
    public Optional<RegionDto> findRegionById(UUID regionId) {
        return regionRepository.findById(regionId).map(this::toRegionDto);
    }

    @Override
    public Optional<DistrictDto> findDistrictById(UUID districtId) {
        return districtRepository.findById(districtId).map(this::toDistrictDto);
    }

    @Override
    public boolean isDistrictInRegion(UUID districtId, UUID regionId) {
        return districtRepository.existsByIdAndRegionId(districtId, regionId);
    }

    private RegionDto toRegionDto(Region region) {
        return new RegionDto(region.getId(), region.getCode(), region.getNameUz(), region.getNameRu());
    }

    private DistrictDto toDistrictDto(District district) {
        return new DistrictDto(
                district.getId(),
                district.getRegion().getId(),
                district.getCode(),
                district.getNameUz(),
                district.getNameRu()
        );
    }
}
