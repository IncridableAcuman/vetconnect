package com.vetconnect.moderation.infrastructure.web;

import com.vetconnect.moderation.application.AdminUserModerationService;
import com.vetconnect.moderation.application.dto.AdminModerationActionResponse;
import com.vetconnect.moderation.application.dto.BlockUserRequest;
import com.vetconnect.moderation.application.dto.UnblockUserRequest;
import com.vetconnect.shared.api.ApiResponse;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Administrative account moderation endpoints. The acting administrator is
 * always resolved from the authenticated principal, never from the request.
 */
@RestController
@RequestMapping("/api/v1/admin/users")
@PreAuthorize("hasRole('ADMIN')")
public class AdminUserController {

    private final AdminUserModerationService service;

    public AdminUserController(AdminUserModerationService service) {
        this.service = service;
    }

    @PostMapping("/{id}/block")
    public ApiResponse<AdminModerationActionResponse> block(
            @PathVariable UUID id,
            @Valid @RequestBody BlockUserRequest req
    ) {
        return ApiResponse.ok(service.block(id, req.reason().trim()));
    }

    @PostMapping("/{id}/unblock")
    public ApiResponse<AdminModerationActionResponse> unblock(
            @PathVariable UUID id,
            @Valid @RequestBody(required = false) UnblockUserRequest req
    ) {
        String reason = (req == null || req.reason() == null) ? null : req.reason().trim();
        return ApiResponse.ok(service.unblock(id, reason));
    }
}
