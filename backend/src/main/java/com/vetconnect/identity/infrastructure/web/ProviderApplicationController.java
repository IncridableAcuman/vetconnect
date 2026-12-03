package com.vetconnect.identity.infrastructure.web;

import com.vetconnect.identity.application.ProviderApplicationService;
import com.vetconnect.identity.application.dto.ProviderApplicationDtos;
import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.security.CurrentUserProvider;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Provider application endpoints for the authenticated user.
 */
@RestController
@RequestMapping("/api/v1/users/me/provider-applications")
public class ProviderApplicationController {

    private final ProviderApplicationService providerApplicationService;
    private final CurrentUserProvider currentUserProvider;

    public ProviderApplicationController(
            ProviderApplicationService providerApplicationService,
            CurrentUserProvider currentUserProvider
    ) {
        this.providerApplicationService = providerApplicationService;
        this.currentUserProvider = currentUserProvider;
    }

    @PostMapping
    @PreAuthorize("hasRole('USER')")
    public ResponseEntity<ApiResponse<ProviderApplicationDtos.ProviderApplicationResponse>> submit(
            @Valid @RequestBody
            ProviderApplicationDtos.SubmitProviderApplicationCommand command
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(
                providerApplicationService.submit(
                        currentUserProvider.currentUserId(),
                        command
                )
        ));
    }

    @GetMapping
    public ApiResponse<List<ProviderApplicationDtos.ProviderApplicationResponse>> listMine() {
        return ApiResponse.ok(
                providerApplicationService.listMine(currentUserProvider.currentUserId())
        );
    }
}
