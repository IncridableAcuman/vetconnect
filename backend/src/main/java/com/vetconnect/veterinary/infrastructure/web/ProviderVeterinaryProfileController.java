package com.vetconnect.veterinary.infrastructure.web;

import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.security.CurrentUserProvider;
import com.vetconnect.veterinary.application.VeterinaryProfileService;
import com.vetconnect.veterinary.application.dto.VeterinaryDtos;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * PROVIDER self-service endpoints. Ownership is always derived from the
 * authenticated principal; `providerUserId` is never accepted from request payloads
 * and no moderation field can be set by the client. Requires PROVIDER role.
 */
@RestController
@RequestMapping("/api/v1/provider/veterinary-profile")
@PreAuthorize("hasRole('PROVIDER')")
public class ProviderVeterinaryProfileController {

    private final VeterinaryProfileService veterinaryProfileService;
    private final CurrentUserProvider currentUserProvider;

    public ProviderVeterinaryProfileController(
            VeterinaryProfileService veterinaryProfileService,
            CurrentUserProvider currentUserProvider
    ) {
        this.veterinaryProfileService = veterinaryProfileService;
        this.currentUserProvider = currentUserProvider;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<VeterinaryDtos.VeterinaryProfileDto>> create(
            @Valid @RequestBody VeterinaryDtos.UpsertVeterinaryProfileCommand command
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(
                veterinaryProfileService.createMyProfile(currentUserProvider.currentUserId(), command)
        ));
    }

    @GetMapping("/me")
    public ApiResponse<VeterinaryDtos.VeterinaryProfileDto> me() {
        return ApiResponse.ok(
                veterinaryProfileService.getMyProfile(currentUserProvider.currentUserId())
        );
    }

    @PutMapping("/me")
    public ApiResponse<VeterinaryDtos.VeterinaryProfileDto> updateMe(
            @Valid @RequestBody VeterinaryDtos.UpsertVeterinaryProfileCommand command
    ) {
        return ApiResponse.ok(
                veterinaryProfileService.updateMyProfile(currentUserProvider.currentUserId(), command)
        );
    }

    @PostMapping("/me/resubmit")
    public ApiResponse<VeterinaryDtos.VeterinaryProfileDto> resubmit() {
        return ApiResponse.ok(
                veterinaryProfileService.resubmitMyProfile(currentUserProvider.currentUserId())
        );
    }

    @PostMapping("/me/activate")
    public ApiResponse<VeterinaryDtos.VeterinaryProfileDto> activate() {
        return ApiResponse.ok(
                veterinaryProfileService.activateMyProfile(currentUserProvider.currentUserId())
        );
    }

    @PostMapping("/me/deactivate")
    public ApiResponse<VeterinaryDtos.VeterinaryProfileDto> deactivate() {
        return ApiResponse.ok(
                veterinaryProfileService.deactivateMyProfile(currentUserProvider.currentUserId())
        );
    }
}
