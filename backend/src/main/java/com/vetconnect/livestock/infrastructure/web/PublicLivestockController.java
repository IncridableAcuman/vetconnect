package com.vetconnect.livestock.infrastructure.web;

import com.vetconnect.livestock.api.LivestockPhotoStoragePort;
import com.vetconnect.livestock.application.LivestockListingService;
import com.vetconnect.livestock.application.dto.LivestockDtos;
import com.vetconnect.livestock.domain.LivestockGender;
import com.vetconnect.livestock.domain.LivestockListingFilter;
import com.vetconnect.livestock.domain.LivestockSort;
import com.vetconnect.livestock.domain.LivestockType;
import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.security.CurrentUserProvider;
import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public livestock marketplace. Readable by GUEST, USER, PROVIDER, ADMIN; only
 * approved + active + unblocked + non-deleted listings are returned. No internal
 * moderation/owner/storage data is exposed. Photos served via controlled endpoint.
 */
@RestController
@RequestMapping("/api/v1/livestock")
public class PublicLivestockController {

    private final LivestockListingService service;
    private final CurrentUserProvider currentUserProvider;

    public PublicLivestockController(LivestockListingService service, CurrentUserProvider currentUserProvider) {
        this.service = service;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<PageResponse<LivestockDtos.LivestockPublicDto>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String name,
            @RequestParam(required = false) LivestockType livestockType,
            @RequestParam(required = false) String breed,
            @RequestParam(required = false) LivestockGender gender,
            @RequestParam(required = false) Integer minAgeMonths,
            @RequestParam(required = false) Integer maxAgeMonths,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(required = false) UUID regionId,
            @RequestParam(required = false) UUID districtId,
            @RequestParam(required = false) String sort
    ) {
        LivestockListingFilter filter = new LivestockListingFilter(
                firstNonBlank(name, q), livestockType, breed, gender, minAgeMonths, maxAgeMonths,
                minPrice, maxPrice, regionId, districtId);
        return ApiResponse.ok(service.listPublic(filter, page, size, LivestockSort.parse(sort)));
    }

    @GetMapping("/{id}")
    public ApiResponse<LivestockDtos.LivestockPublicDto> get(@PathVariable("id") UUID id) {
        return ApiResponse.ok(service.getPublicById(id));
    }

    /** Controlled photo serving; `nosniff`. Public only for public listings; owner/admin for own/hidden. */
    @GetMapping("/{id}/photos/{photoId}")
    public ResponseEntity<byte[]> photo(@PathVariable("id") UUID id, @PathVariable("photoId") UUID photoId) {
        UUID requesterId = tryCurrentUserId();
        boolean admin = requesterId != null && safeHasRole("ADMIN");
        LivestockPhotoStoragePort.StoredPhoto photo = service.loadPhoto(id, photoId, requesterId, admin);
        // Guests can only ever reach publicly visible listings' photos, so those
        // responses are safe for shared caches. Authenticated callers may be the
        // owner/admin previewing a hidden listing, so their responses stay private.
        String cacheControl = requesterId == null
                ? "public, max-age=86400"
                : "private, max-age=86400";
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(photo.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CACHE_CONTROL, cacheControl)
                .body(photo.content());
    }

    private UUID tryCurrentUserId() {
        try {
            return currentUserProvider.currentUserId();
        } catch (RuntimeException ex) {
            return null; // guest
        }
    }

    private boolean safeHasRole(String role) {
        try {
            return currentUserProvider.hasRole(role);
        } catch (RuntimeException ex) {
            return false;
        }
    }

    private static String firstNonBlank(String first, String second) {
        if (first != null && !first.isBlank()) return first;
        if (second != null && !second.isBlank()) return second;
        return null;
    }
}
