package com.vetconnect.identity.infrastructure.web;

import com.vetconnect.identity.application.AdminUserQueryService;
import com.vetconnect.identity.application.dto.AdminUserDtos;
import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.api.PageResponse;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Administrative user directory. Restricted to ADMIN at both the URL-security rule
 * ({@code /api/v1/admin/**}) and the method-security layer.
 */
@RestController("adminUserDirectoryController")
@RequestMapping("/api/v1/admin/users")
@PreAuthorize("hasRole('ADMIN')")
public class AdminUserController {

    private final AdminUserQueryService adminUserQueryService;

    public AdminUserController(AdminUserQueryService adminUserQueryService) {
        this.adminUserQueryService = adminUserQueryService;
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
}
