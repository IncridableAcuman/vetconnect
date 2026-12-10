package com.vetconnect.identity.infrastructure.web;

import com.vetconnect.identity.application.ProviderApplicationService;
import com.vetconnect.identity.application.dto.ProviderApplicationDtos;
import com.vetconnect.identity.domain.ProviderApplicationStatus;
import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.security.CurrentUserProvider;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Administrative Identity review endpoints. Access is restricted to ADMIN at both the
 * URL rule and method-security layers.
 */
@RestController
@RequestMapping("/api/v1/admin/identity/provider-applications")
@PreAuthorize("hasRole('ADMIN')")
public class AdminIdentityController {

    private final ProviderApplicationService providerApplicationService;
    private final CurrentUserProvider currentUserProvider;

    public AdminIdentityController(
            ProviderApplicationService providerApplicationService,
            CurrentUserProvider currentUserProvider
    ) {
        this.providerApplicationService = providerApplicationService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<PageResponse<ProviderApplicationDtos.AdminProviderApplicationSummaryResponse>>
    listApplications(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) ProviderApplicationStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String sort
    ) {
        return ApiResponse.ok(
                providerApplicationService.listForReview(q, status, page, size, sort)
        );
    }

    @GetMapping("/{id}")
    public ApiResponse<ProviderApplicationDtos.AdminProviderApplicationDetailResponse> getApplication(
            @PathVariable("id") UUID applicationId
    ) {
        return ApiResponse.ok(providerApplicationService.getForReview(applicationId));
    }

    @PostMapping("/{id}/approve")
    public ApiResponse<ProviderApplicationDtos.ProviderApplicationResponse> approve(
            @PathVariable("id") UUID applicationId
    ) {
        return ApiResponse.ok(providerApplicationService.approve(
                applicationId,
                currentUserProvider.currentUserId()
        ));
    }

    @PostMapping("/{id}/reject")
    public ApiResponse<ProviderApplicationDtos.ProviderApplicationResponse> reject(
            @PathVariable("id") UUID applicationId,
            @Valid @RequestBody
            ProviderApplicationDtos.RejectProviderApplicationCommand command
    ) {
        return ApiResponse.ok(providerApplicationService.reject(
                applicationId,
                currentUserProvider.currentUserId(),
                command.reason()
        ));
    }
}
