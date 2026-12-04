package com.vetconnect.pharmacy.infrastructure.web;

import com.vetconnect.pharmacy.application.PharmacyBranchService;
import com.vetconnect.pharmacy.application.dto.PharmacyDtos;
import com.vetconnect.pharmacy.domain.PharmacyBranchFilter;
import com.vetconnect.pharmacy.domain.PharmacySort;
import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.api.PageResponse;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public pharmacy directory. Readable by GUEST, USER, PROVIDER and ADMIN; only
 * approved, unblocked, non-deleted branches are ever returned. No internal
 * moderation data is exposed.
 */
@RestController
@RequestMapping("/api/v1/pharmacies")
public class PublicPharmacyController {

    private final PharmacyBranchService pharmacyBranchService;

    public PublicPharmacyController(PharmacyBranchService pharmacyBranchService) {
        this.pharmacyBranchService = pharmacyBranchService;
    }

    @GetMapping
    public ApiResponse<PageResponse<PharmacyDtos.PharmacyPublicDto>> listPharmacies(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String name,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) UUID regionId,
            @RequestParam(required = false) UUID districtId,
            @RequestParam(required = false) String sort
    ) {
        PharmacyBranchFilter filter = new PharmacyBranchFilter(
                firstNonBlank(name, q),
                regionId,
                districtId
        );
        return ApiResponse.ok(pharmacyBranchService.listPublic(
                filter,
                page,
                size,
                PharmacySort.parse(sort)
        ));
    }

    @GetMapping("/{id}")
    public ApiResponse<PharmacyDtos.PharmacyPublicDto> getPharmacy(@PathVariable("id") UUID id) {
        return ApiResponse.ok(pharmacyBranchService.getPublicById(id));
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
