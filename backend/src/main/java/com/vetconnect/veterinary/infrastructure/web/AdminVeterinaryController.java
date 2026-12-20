package com.vetconnect.veterinary.infrastructure.web;

import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.security.CurrentUserProvider;
import com.vetconnect.veterinary.application.VeterinaryProfileService;
import com.vetconnect.veterinary.application.dto.VeterinaryDtos;
import com.vetconnect.veterinary.domain.ApprovalStatus;
import jakarta.validation.Valid;
import java.util.Locale;
import java.util.UUID;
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
 * ADMIN moderation endpoints. Strictly require ADMIN at both the URL-security and
 * method-security layers. Reviewer identity is taken from the authenticated
 * principal; a provider can never approve or reject their own profile. All review
 * actions run in a single transaction and record reviewer + timestamp.
 */
@RestController
@RequestMapping("/api/v1/admin/veterinarians")
@PreAuthorize("hasRole('ADMIN')")
public class AdminVeterinaryController {

    private final VeterinaryProfileService veterinaryProfileService;
    private final CurrentUserProvider currentUserProvider;

    public AdminVeterinaryController(
            VeterinaryProfileService veterinaryProfileService,
            CurrentUserProvider currentUserProvider
    ) {
        this.veterinaryProfileService = veterinaryProfileService;
        this.currentUserProvider = currentUserProvider;
    }

    /**
     * Moderation queue. Defaults to awaiting-review (PENDING); `status` filters by
     * approval status and `ALL` returns every status. Pagination + stable FIFO
     * ordering.
     */
    @GetMapping
    public ApiResponse<PageResponse<VeterinaryDtos.VeterinaryModerationDto>> listForReview(
            @RequestParam(defaultValue = "PENDING") String status,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) Boolean deleted,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ApiResponse.ok(
                veterinaryProfileService.listForModeration(parseStatus(status), active, deleted, page, size));
    }

    /** `ALL` (any case) means no status filter; unknown values are a 400. */
    private static ApprovalStatus parseStatus(String status) {
        String normalized = status == null ? "" : status.trim();
        if (normalized.isEmpty() || "ALL".equalsIgnoreCase(normalized)) {
            return null;
        }
        try {
            return ApprovalStatus.valueOf(normalized.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(
                    "INVALID_PARAMETER",
                    HttpStatus.BAD_REQUEST,
                    "Unknown approval status: " + status
            );
        }
    }

    @GetMapping("/{id}")
    public ApiResponse<VeterinaryDtos.VeterinaryModerationDto> getForReview(
            @PathVariable("id") UUID id
    ) {
        return ApiResponse.ok(veterinaryProfileService.getForModeration(id));
    }

    @PostMapping("/{id}/approve")
    public ApiResponse<VeterinaryDtos.VeterinaryModerationDto> approve(
            @PathVariable("id") UUID id
    ) {
        return ApiResponse.ok(veterinaryProfileService.approve(id, currentUserProvider.currentUserId()));
    }

    @PostMapping("/{id}/reject")
    public ApiResponse<VeterinaryDtos.VeterinaryModerationDto> reject(
            @PathVariable("id") UUID id,
            @Valid @RequestBody VeterinaryDtos.RejectVeterinaryProfileCommand command
    ) {
        return ApiResponse.ok(veterinaryProfileService.reject(
                id,
                currentUserProvider.currentUserId(),
                command.reason()
        ));
    }

    @PostMapping("/{id}/activate")
    public ApiResponse<VeterinaryDtos.VeterinaryModerationDto> activate(
            @PathVariable("id") UUID id
    ) {
        return ApiResponse.ok(veterinaryProfileService.activate(id, currentUserProvider.currentUserId()));
    }

    @PostMapping("/{id}/deactivate")
    public ApiResponse<VeterinaryDtos.VeterinaryModerationDto> deactivate(
            @PathVariable("id") UUID id
    ) {
        return ApiResponse.ok(veterinaryProfileService.deactivate(id, currentUserProvider.currentUserId()));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> softDelete(@PathVariable("id") UUID id) {
        veterinaryProfileService.softDelete(id, currentUserProvider.currentUserId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/restore")
    public ApiResponse<VeterinaryDtos.VeterinaryModerationDto> restore(
            @PathVariable("id") UUID id
    ) {
        return ApiResponse.ok(veterinaryProfileService.restore(id, currentUserProvider.currentUserId()));
    }
}
