package com.vetconnect.shared.notification;

import com.vetconnect.shared.api.ApiResponse;
import com.vetconnect.shared.api.PageResponse;
import com.vetconnect.shared.security.CurrentUserProvider;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * In-app notification endpoints for the authenticated user. The recipient is
 * always the server-resolved principal; no path or query parameter can select
 * another user's notifications.
 */
@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {

    private final NotificationService notificationService;
    private final CurrentUserProvider currentUserProvider;

    public NotificationController(
            NotificationService notificationService,
            CurrentUserProvider currentUserProvider
    ) {
        this.notificationService = notificationService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<PageResponse<NotificationDtos.NotificationResponse>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ApiResponse.ok(notificationService.getUserNotifications(
                currentUserProvider.currentUserId(), page, size));
    }

    @GetMapping("/unread-count")
    public ApiResponse<NotificationDtos.UnreadCountResponse> unreadCount() {
        long unread = notificationService.getUnreadCount(currentUserProvider.currentUserId());
        return ApiResponse.ok(new NotificationDtos.UnreadCountResponse(unread));
    }

    @PostMapping("/{id}/read")
    public ResponseEntity<Void> markAsRead(@PathVariable("id") Long id) {
        notificationService.markAsRead(id, currentUserProvider.currentUserId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/read-all")
    public ApiResponse<NotificationDtos.MarkAllReadResponse> markAllAsRead() {
        int updated = notificationService.markAllAsRead(currentUserProvider.currentUserId());
        return ApiResponse.ok(new NotificationDtos.MarkAllReadResponse(updated));
    }
}
