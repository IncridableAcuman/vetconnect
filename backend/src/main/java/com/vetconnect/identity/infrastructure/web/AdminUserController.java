package com.vetconnect.identity.infrastructure.web;

import com.vetconnect.identity.application.AdminPasswordResetService;
import com.vetconnect.identity.application.AdminUserCommandService;
import com.vetconnect.identity.application.AdminUserQueryService;
import com.vetconnect.identity.application.dto.AdminUserDtos;
import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.api.PageResponse;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Administrative user directory and lifecycle. Restricted to ADMIN at both the
 * URL-security rule ({@code /api/v1/admin/**}) and the method-security layer.
 */
@RestController("adminUserDirectoryController")
@RequestMapping("/api/v1/admin/users")
@PreAuthorize("hasRole('ADMIN')")
public class AdminUserController {

    private final AdminUserQueryService adminUserQueryService;
    private final AdminUserCommandService adminUserCommandService;
    private final AdminPasswordResetService adminPasswordResetService;

    public AdminUserController(
            AdminUserQueryService adminUserQueryService,
            AdminUserCommandService adminUserCommandService,
            AdminPasswordResetService adminPasswordResetService
    ) {
        this.adminUserQueryService = adminUserQueryService;
        this.adminUserCommandService = adminUserCommandService;
        this.adminPasswordResetService = adminPasswordResetService;
    }

    @GetMapping
    public ApiResponse<PageResponse<AdminUserDtos.AdminUserSummaryResponse>> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String sort
    ) {
        return ApiResponse.ok(adminUserQueryService.list(q, role, status, page, size, sort));
    }

    @GetMapping("/{id}")
    public ApiResponse<AdminUserDtos.AdminUserDetailResponse> get(
            @PathVariable("id") UUID id
    ) {
        return ApiResponse.ok(adminUserQueryService.get(id));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<AdminUserDtos.AdminUserDetailResponse>> create(
            @Valid @RequestBody AdminUserDtos.CreateUserRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(adminUserCommandService.createUser(request)));
    }

    @PatchMapping("/{id}/roles")
    public ApiResponse<AdminUserDtos.AdminUserDetailResponse> updateRoles(
            @PathVariable("id") UUID id,
            @Valid @RequestBody AdminUserDtos.UpdateRolesRequest request
    ) {
        return ApiResponse.ok(adminUserCommandService.updateRoles(id, request));
    }

    @PostMapping("/{id}/password-reset")
    public ApiResponse<AdminUserDtos.PasswordResetInitiationResponse> initiatePasswordReset(
            @PathVariable("id") UUID id
    ) {
        return ApiResponse.ok(adminPasswordResetService.initiateReset(id));
    }
}
