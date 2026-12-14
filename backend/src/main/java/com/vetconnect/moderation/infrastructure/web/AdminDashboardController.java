package com.vetconnect.moderation.infrastructure.web;

import com.vetconnect.moderation.application.AdminDashboardService;
import com.vetconnect.moderation.application.dto.AdminDashboardDtos;
import com.vetconnect.shared.api.ApiResponse;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Admin dashboard endpoint. Access restricted to ADMIN.
 */
@RestController
@RequestMapping("/api/v1/admin/dashboard")
@PreAuthorize("hasRole('ADMIN')")
public class AdminDashboardController {

    private final AdminDashboardService adminDashboardService;

    public AdminDashboardController(AdminDashboardService adminDashboardService) {
        this.adminDashboardService = adminDashboardService;
    }

    @GetMapping
    public ApiResponse<AdminDashboardDtos.AdminDashboardResponse> getDashboard() {
        return ApiResponse.ok(adminDashboardService.getDashboard());
    }

    /**
     * Bounded time-series analytics. {@code from}/{@code to} accept ISO dates
     * or instants; both are optional (default: last 30 UTC days).
     */
    @GetMapping("/analytics")
    public ApiResponse<AdminDashboardDtos.AnalyticsResponse> getAnalytics(
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to) {
        return ApiResponse.ok(adminDashboardService.getAnalytics(from, to));
    }
}