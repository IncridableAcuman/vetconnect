package com.vetconnect.livestock.infrastructure.web;

import com.vetconnect.livestock.application.LivestockListingService;
import com.vetconnect.livestock.application.dto.LivestockDtos;
import com.vetconnect.livestock.domain.ApprovalStatus;
import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.security.CurrentUserProvider;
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
 * ADMIN livestock moderation. Strictly `hasRole('ADMIN')`. Reviewer identity
 * from authenticated principal; owner cannot review own listing; transactional.
 */
@RestController
@RequestMapping("/api/v1/admin/livestock")
@PreAuthorize("hasRole('ADMIN')")
public class AdminLivestockController {

    private final LivestockListingService service;
    private final CurrentUserProvider currentUserProvider;

    public AdminLivestockController(LivestockListingService service, CurrentUserProvider currentUserProvider) {
        this.service = service;
        this.currentUserProvider = currentUserProvider;
    }

    /** Default PENDING; `status` filter; optional `deleted`; pagination; stable FIFO. */
    @GetMapping
    public ApiResponse<PageResponse<LivestockDtos.LivestockModerationDto>> listForReview(
            @RequestParam(defaultValue = "PENDING") String status,
            @RequestParam(required = false) Boolean deleted,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ApiResponse.ok(service.listForModeration(parseStatus(status), deleted, page, size));
    }

    @GetMapping("/{id}")
    public ApiResponse<LivestockDtos.LivestockModerationDto> getForReview(@PathVariable("id") UUID id) {
        return ApiResponse.ok(service.getForModeration(id));
    }

    @PostMapping("/{id}/approve")
    public ApiResponse<LivestockDtos.LivestockModerationDto> approve(@PathVariable("id") UUID id) {
        return ApiResponse.ok(service.approve(id, currentUserProvider.currentUserId()));
    }

    @PostMapping("/{id}/reject")
    public ApiResponse<LivestockDtos.LivestockModerationDto> reject(
            @PathVariable("id") UUID id,
            @Valid @RequestBody LivestockDtos.RejectLivestockCommand command
    ) {
        return ApiResponse.ok(service.reject(id, currentUserProvider.currentUserId(), command.reason()));
    }

    @PostMapping("/{id}/activate")
    public ApiResponse<LivestockDtos.LivestockModerationDto> activate(@PathVariable("id") UUID id) {
        return ApiResponse.ok(service.activateByAdmin(id, currentUserProvider.currentUserId()));
    }

    @PostMapping("/{id}/deactivate")
    public ApiResponse<LivestockDtos.LivestockModerationDto> deactivate(@PathVariable("id") UUID id) {
        return ApiResponse.ok(service.deactivateByAdmin(id, currentUserProvider.currentUserId()));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> softDelete(@PathVariable("id") UUID id) {
        service.softDeleteByAdmin(id, currentUserProvider.currentUserId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/restore")
    public ApiResponse<LivestockDtos.LivestockModerationDto> restore(@PathVariable("id") UUID id) {
        return ApiResponse.ok(service.restoreByAdmin(id, currentUserProvider.currentUserId()));
    }

    private static ApprovalStatus parseStatus(String status) {
        if (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status)) {
            return null;
        }
        try {
            return ApprovalStatus.valueOf(status.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new BusinessException("VALIDATION_ERROR", HttpStatus.BAD_REQUEST, "Unknown moderation status: " + status);
        }
    }
}
