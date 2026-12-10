package com.vetconnect.moderation.application;

import com.vetconnect.identity.api.UserModerationPort;
import com.vetconnect.livestock.api.LivestockModerationPort;
import com.vetconnect.moderation.application.dto.AdminModerationActionResponse;
import com.vetconnect.pharmacy.api.PharmacyModerationPort;
import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditEvent;
import com.vetconnect.shared.audit.AdminAuditPort;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import com.vetconnect.shared.exception.BusinessException;
import com.vetconnect.shared.security.CurrentUserProvider;
import com.vetconnect.veterinary.api.VeterinaryModerationPort;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Orchestrates an administrative account block/unblock as a single unit of
 * work: the account status change, refresh-token revocation, owner-content
 * suspension/restore and the audit record all commit or roll back together.
 *
 * <p>The acting administrator is resolved exclusively from
 * {@link CurrentUserProvider}; callers cannot supply an actor id.</p>
 */
@Service
public class AdminUserModerationService {

    private final UserModerationPort userModerationPort;
    private final VeterinaryModerationPort veterinaryModerationPort;
    private final PharmacyModerationPort pharmacyModerationPort;
    private final LivestockModerationPort livestockModerationPort;
    private final AdminAuditPort adminAuditPort;
    private final CurrentUserProvider currentUserProvider;

    public AdminUserModerationService(
            UserModerationPort userModerationPort,
            VeterinaryModerationPort veterinaryModerationPort,
            PharmacyModerationPort pharmacyModerationPort,
            LivestockModerationPort livestockModerationPort,
            AdminAuditPort adminAuditPort,
            CurrentUserProvider currentUserProvider
    ) {
        this.userModerationPort = userModerationPort;
        this.veterinaryModerationPort = veterinaryModerationPort;
        this.pharmacyModerationPort = pharmacyModerationPort;
        this.livestockModerationPort = livestockModerationPort;
        this.adminAuditPort = adminAuditPort;
        this.currentUserProvider = currentUserProvider;
    }

    @Transactional
    public AdminModerationActionResponse block(UUID targetId, String reason) {
        String normalizedReason = requireReason(reason);
        UUID actorId = currentUserProvider.currentUserId();

        userModerationPort.blockUser(targetId, actorId, normalizedReason);
        veterinaryModerationPort.suspendByOwner(targetId);
        pharmacyModerationPort.suspendByOwner(targetId);
        livestockModerationPort.suspendByOwner(targetId);
        adminAuditPort.record(new AdminAuditEvent(
                actorId,
                AdminAuditTargetType.USER,
                targetId,
                AdminAuditAction.BLOCK_USER,
                normalizedReason,
                Map.of("previousStatus", "ACTIVE", "newStatus", "BLOCKED")
        ));

        return new AdminModerationActionResponse(targetId, "BLOCK", "BLOCKED");
    }

    @Transactional
    public AdminModerationActionResponse unblock(UUID targetId, String reason) {
        UUID actorId = currentUserProvider.currentUserId();

        userModerationPort.unblockUser(targetId, actorId, reason);
        veterinaryModerationPort.restoreByOwner(targetId);
        pharmacyModerationPort.restoreByOwner(targetId);
        livestockModerationPort.restoreByOwner(targetId);
        adminAuditPort.record(new AdminAuditEvent(
                actorId,
                AdminAuditTargetType.USER,
                targetId,
                AdminAuditAction.UNBLOCK_USER,
                reason,
                Map.of("previousStatus", "BLOCKED", "newStatus", "ACTIVE")
        ));

        return new AdminModerationActionResponse(targetId, "UNBLOCK", "ACTIVE");
    }

    private static String requireReason(String reason) {
        if (reason == null || reason.isBlank()) {
            throw new BusinessException(
                    "VALIDATION_ERROR", HttpStatus.BAD_REQUEST, "A block reason is required");
        }
        return reason.trim();
    }
}
