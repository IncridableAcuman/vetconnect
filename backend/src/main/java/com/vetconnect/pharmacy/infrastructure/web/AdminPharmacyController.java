package com.vetconnect.pharmacy.infrastructure.web;

import com.vetconnect.pharmacy.application.PharmacyBranchService;
import com.vetconnect.pharmacy.application.dto.PharmacyDtos;
import com.vetconnect.pharmacy.domain.ApprovalStatus;
import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.security.CurrentUserProvider;
import jakarta.validation.Valid;
import java.util.UUID;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * ADMIN pharmacy moderation endpoints. Strictly require ADMIN at both the
 * URL-security and method-security layers. Reviewer identity is taken from the
 * authenticated principal; a provider can never approve or reject their own branch.
 * All review actions run in a single transaction and record reviewer + timestamp.
 */
@RestController
@RequestMapping("/api/v1/admin/pharmacies")
@PreAuthorize("hasRole('ADMIN')")
public class AdminPharmacyController {

    private final PharmacyBranchService pharmacyBranchService;
    private final CurrentUserProvider currentUserProvider;

    public AdminPharmacyController(
            PharmacyBranchService pharmacyBranchService,
            CurrentUserProvider currentUserProvider
    ) {
        this.pharmacyBranchService = pharmacyBranchService;
        this.currentUserProvider = currentUserProvider;
    }

    /**
     * Moderation queue. Defaults to awaiting-review (PENDING); `status` filters by
     * approval status. Pagination + stable FIFO ordering.
     */
    @GetMapping
    public ApiResponse<PageResponse<PharmacyDtos.PharmacyModerationDto>> listForReview(
            @RequestParam(defaultValue = "PENDING") String status,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) Boolean deleted,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        ApprovalStatus effectiveStatus = parseStatus(status);
        return ApiResponse.ok(
                pharmacyBranchService.listForModeration(effectiveStatus, active, deleted, page, size));
    }

    /**
     * `ALL` (or blank) means no status filter. Unknown values are rejected as a bad
     * request rather than surfacing an internal conversion error.
     */
    private static ApprovalStatus parseStatus(String status) {
        if (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status)) {
            return null;
        }
        try {
            return ApprovalStatus.valueOf(status.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(
                    "VALIDATION_ERROR",
                    HttpStatus.BAD_REQUEST,
                    "Unknown approval status: " + status
            );
        }
    }

    @GetMapping("/{id}")
    public ApiResponse<PharmacyDtos.PharmacyModerationDto> getForReview(
            @PathVariable("id") UUID id
    ) {
        return ApiResponse.ok(pharmacyBranchService.getForModeration(id));
    }

    @PostMapping("/{id}/approve")
    public ApiResponse<PharmacyDtos.PharmacyModerationDto> approve(@PathVariable("id") UUID id) {
        return ApiResponse.ok(pharmacyBranchService.approve(
                id, currentUserProvider.currentUserId()));
    }

    @PostMapping("/{id}/reject")
    public ApiResponse<PharmacyDtos.PharmacyModerationDto> reject(
            @PathVariable("id") UUID id,
            @Valid @RequestBody PharmacyDtos.RejectPharmacyBranchCommand command
    ) {
        return ApiResponse.ok(pharmacyBranchService.reject(
                id,
                currentUserProvider.currentUserId(),
                command.reason()
        ));
    }

    @PostMapping("/{id}/activate")
    public ApiResponse<PharmacyDtos.PharmacyModerationDto> activate(@PathVariable("id") UUID id) {
        return ApiResponse.ok(pharmacyBranchService.activate(
                id, currentUserProvider.currentUserId()));
    }

    @PostMapping("/{id}/deactivate")
    public ApiResponse<PharmacyDtos.PharmacyModerationDto> deactivate(@PathVariable("id") UUID id) {
        return ApiResponse.ok(pharmacyBranchService.deactivate(
                id, currentUserProvider.currentUserId()));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> softDelete(@PathVariable("id") UUID id) {
        pharmacyBranchService.softDelete(id, currentUserProvider.currentUserId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/restore")
    public ApiResponse<PharmacyDtos.PharmacyModerationDto> restore(@PathVariable("id") UUID id) {
        return ApiResponse.ok(pharmacyBranchService.restore(
                id, currentUserProvider.currentUserId()));
    }
}
