package com.vetconnect.livestock.infrastructure.web;

import com.vetconnect.livestock.application.LivestockListingService;
import com.vetconnect.livestock.application.dto.LivestockDtos;
import com.vetconnect.livestock.domain.LivestockListingStatus;
import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.security.CurrentUserProvider;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * Owner self-service. Requires an authenticated account; owner can be `USER` or
 * `PROVIDER` (subject to existing account restrictions; no new role). Ownership
 * always derived from authenticated principal; only own listings; no
 * client-controlled moderation/owner fields. No separate auth.
 */
@RestController
@RequestMapping("/api/v1/my/livestock")
@PreAuthorize("hasAnyRole('USER','PROVIDER')")
public class OwnerLivestockController {

    private final LivestockListingService service;
    private final CurrentUserProvider currentUserProvider;

    public OwnerLivestockController(LivestockListingService service, CurrentUserProvider currentUserProvider) {
        this.service = service;
        this.currentUserProvider = currentUserProvider;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<LivestockDtos.LivestockOwnerDto>> create(
            @Valid @RequestBody LivestockDtos.CreateLivestockCommand command
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(
                service.createListing(currentUserProvider.currentUserId(), command)));
    }

    @GetMapping
    public ApiResponse<PageResponse<LivestockDtos.LivestockOwnerDto>> listMine(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size
    ) {
        return ApiResponse.ok(service.listMyListings(currentUserProvider.currentUserId(), page, size));
    }

    @GetMapping("/stats")
    public ApiResponse<LivestockDtos.LivestockOwnerStats> stats() {
        return ApiResponse.ok(service.getOwnerStats(currentUserProvider.currentUserId()));
    }

    @GetMapping("/{id}")
    public ApiResponse<LivestockDtos.LivestockOwnerDto> getMine(@PathVariable("id") UUID id) {
        return ApiResponse.ok(service.getMyListing(currentUserProvider.currentUserId(), id));
    }

    @PutMapping("/{id}")
    public ApiResponse<LivestockDtos.LivestockOwnerDto> updateMine(
            @PathVariable("id") UUID id,
            @Valid @RequestBody LivestockDtos.UpdateLivestockCommand command
    ) {
        return ApiResponse.ok(service.updateMyListing(currentUserProvider.currentUserId(), id, command));
    }

    @PatchMapping("/{id}/status")
    public ApiResponse<LivestockDtos.LivestockOwnerDto> updateStatus(
            @PathVariable("id") UUID id,
            @Valid @RequestBody LivestockDtos.UpdateListingStatusCommand command
    ) {
        return ApiResponse.ok(service.updateMyListingStatus(
                currentUserProvider.currentUserId(), id, command.listingStatus()));
    }

    @PostMapping("/{id}/resubmit")
    public ApiResponse<LivestockDtos.LivestockOwnerDto> resubmit(@PathVariable("id") UUID id) {
        return ApiResponse.ok(service.resubmitMyListing(currentUserProvider.currentUserId(), id));
    }

    /** Soft-delete own listing; non-owned or already deleted → standard 404. */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteMine(@PathVariable("id") UUID id) {
        service.deleteMyListing(currentUserProvider.currentUserId(), id);
        return ResponseEntity.noContent().build();
    }

    // ---------------- photos (max 5, owner-only) ----------------

    @PostMapping(value = "/{id}/photos", consumes = "multipart/form-data")
    public ResponseEntity<ApiResponse<LivestockDtos.LivestockPhotoDto>> addPhoto(
            @PathVariable("id") UUID id,
            @RequestPart("file") MultipartFile file
    ) throws java.io.IOException {
        LivestockDtos.LivestockPhotoDto photo = service.addPhoto(
                currentUserProvider.currentUserId(), id,
                file.getContentType(), file.getBytes());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(photo));
    }

    @org.springframework.web.bind.annotation.DeleteMapping("/{id}/photos/{photoId}")
    public ResponseEntity<Void> removePhoto(@PathVariable("id") UUID id, @PathVariable("photoId") UUID photoId) {
        service.removePhoto(currentUserProvider.currentUserId(), id, photoId);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/photos/reorder")
    public ApiResponse<List<LivestockDtos.LivestockPhotoDto>> reorderPhotos(
            @PathVariable("id") UUID id,
            @Valid @RequestBody LivestockDtos.ReorderPhotosCommand command
    ) {
        return ApiResponse.ok(service.reorderPhotos(currentUserProvider.currentUserId(), id, command.orderedPhotoIds()));
    }

    @PostMapping("/{id}/photos/{photoId}/primary")
    public ApiResponse<LivestockDtos.LivestockPhotoDto> setPrimary(
            @PathVariable("id") UUID id,
            @PathVariable("photoId") UUID photoId
    ) {
        return ApiResponse.ok(service.setPrimaryPhoto(currentUserProvider.currentUserId(), id, photoId));
    }
}
