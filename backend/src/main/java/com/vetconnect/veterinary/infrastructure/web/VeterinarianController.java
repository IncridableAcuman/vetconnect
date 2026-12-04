package com.vetconnect.veterinary.infrastructure.web;

import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.veterinary.application.VeterinaryProfileService;
import com.vetconnect.veterinary.application.dto.VeterinaryDtos;
import com.vetconnect.veterinary.domain.VeterinaryProfileFilter;
import com.vetconnect.veterinary.domain.VeterinarySort;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public veterinary directory. Readable by GUEST, USER, PROVIDER and ADMIN; only
 * approved, unblocked, non-deleted profiles are ever returned. No internal
 * moderation data is exposed.
 */
@RestController
@RequestMapping("/api/v1/veterinarians")
public class VeterinarianController {

    private final VeterinaryProfileService veterinaryProfileService;

    public VeterinarianController(VeterinaryProfileService veterinaryProfileService) {
        this.veterinaryProfileService = veterinaryProfileService;
    }

    @GetMapping
    public ApiResponse<PageResponse<VeterinaryDtos.VeterinarianPublicDto>> listVeterinarians(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String name,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String specialization,
            @RequestParam(required = false) UUID regionId,
            @RequestParam(required = false) UUID districtId,
            @RequestParam(required = false) Integer minExperience,
            @RequestParam(required = false) Integer minExperienceYears,
            @RequestParam(required = false) String sort
    ) {
        String nameFilter = firstNonBlank(name, q);
        Integer experience = minExperience != null ? minExperience : minExperienceYears;
        Integer safeExperience = experience == null ? null : Math.max(experience, 0);
        VeterinaryProfileFilter filter = new VeterinaryProfileFilter(
                nameFilter,
                blankToNull(specialization),
                regionId,
                districtId,
                safeExperience
        );
        return ApiResponse.ok(veterinaryProfileService.listPublic(
                filter,
                page,
                size,
                VeterinarySort.parse(sort)
        ));
    }

    @GetMapping("/{id}")
    public ApiResponse<VeterinaryDtos.VeterinarianPublicDto> getVeterinarian(
            @PathVariable("id") UUID id
    ) {
        return ApiResponse.ok(veterinaryProfileService.getPublicById(id));
    }

    private static String firstNonBlank(String first, String second) {
        if (first != null && !first.isBlank()) {
            return first;
        }
        return blankToNull(second);
    }

    private static String blankToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value;
    }
}
