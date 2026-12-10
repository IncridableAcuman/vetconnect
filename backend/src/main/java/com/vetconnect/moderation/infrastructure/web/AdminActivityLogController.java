package com.vetconnect.moderation.infrastructure.web;

import com.vetconnect.moderation.application.ActivityLogQueryService;
import com.vetconnect.moderation.application.dto.ActivityLogDtos;
import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Read-only administrative activity log. There is deliberately no mutation,
 * export or deletion endpoint: the audit trail stays append-only.
 */
@RestController
@RequestMapping("/api/v1/admin/activity-log")
@PreAuthorize("hasRole('ADMIN')")
public class AdminActivityLogController {

    private final ActivityLogQueryService activityLogQueryService;

    public AdminActivityLogController(ActivityLogQueryService activityLogQueryService) {
        this.activityLogQueryService = activityLogQueryService;
    }

    @GetMapping
    public ApiResponse<PageResponse<ActivityLogDtos.ActivityLogEntryResponse>> list(
            @RequestParam(required = false) UUID actorId,
            @RequestParam(required = false) AdminAuditAction action,
            @RequestParam(required = false) AdminAuditTargetType targetType,
            @RequestParam(required = false) UUID targetId,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String sort
    ) {
        return ApiResponse.ok(activityLogQueryService.search(
                actorId, action, targetType, targetId, from, to, page, size, sort));
    }
}
