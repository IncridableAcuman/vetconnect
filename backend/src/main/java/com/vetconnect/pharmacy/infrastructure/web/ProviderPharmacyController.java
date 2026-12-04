package com.vetconnect.pharmacy.infrastructure.web;

import com.vetconnect.pharmacy.application.PharmacyBranchService;
import com.vetconnect.pharmacy.application.dto.PharmacyDtos;
import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.security.CurrentUserProvider;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * PROVIDER self-service endpoints. A provider may own and manage multiple pharmacy
 * branches. Ownership is always derived from the authenticated principal;
 * `providerUserId` is never accepted from request payloads and no moderation field
 * can be set by the client. Requires PROVIDER role.
 */
@RestController
@RequestMapping("/api/v1/provider/pharmacies")
@PreAuthorize("hasRole('PROVIDER')")
public class ProviderPharmacyController {

    private final PharmacyBranchService pharmacyBranchService;
    private final CurrentUserProvider currentUserProvider;

    public ProviderPharmacyController(
            PharmacyBranchService pharmacyBranchService,
            CurrentUserProvider currentUserProvider
    ) {
        this.pharmacyBranchService = pharmacyBranchService;
        this.currentUserProvider = currentUserProvider;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<PharmacyDtos.PharmacyBranchDto>> create(
            @Valid @RequestBody PharmacyDtos.UpsertPharmacyBranchCommand command
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(
                pharmacyBranchService.createBranch(
                        currentUserProvider.currentUserId(), command)
        ));
    }

    @GetMapping
    public ApiResponse<PageResponse<PharmacyDtos.PharmacyBranchDto>> listMine(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(required = false) Integer size
    ) {
        // Every owned branch is returned by default; pagination remains available.
        int effectiveSize = size == null ? Integer.MAX_VALUE : size;
        return ApiResponse.ok(pharmacyBranchService.listMyBranches(
                currentUserProvider.currentUserId(), page, effectiveSize));
    }

    @GetMapping("/{id}")
    public ApiResponse<PharmacyDtos.PharmacyBranchDto> getMine(@PathVariable("id") UUID id) {
        return ApiResponse.ok(pharmacyBranchService.getMyBranch(
                currentUserProvider.currentUserId(), id));
    }

    @PutMapping("/{id}")
    public ApiResponse<PharmacyDtos.PharmacyBranchDto> updateMine(
            @PathVariable("id") UUID id,
            @Valid @RequestBody PharmacyDtos.UpsertPharmacyBranchCommand command
    ) {
        return ApiResponse.ok(pharmacyBranchService.updateMyBranch(
                currentUserProvider.currentUserId(), id, command));
    }

    @PostMapping("/{id}/resubmit")
    public ApiResponse<PharmacyDtos.PharmacyBranchDto> resubmit(@PathVariable("id") UUID id) {
        return ApiResponse.ok(pharmacyBranchService.resubmitMyBranch(
                currentUserProvider.currentUserId(), id));
    }
}
