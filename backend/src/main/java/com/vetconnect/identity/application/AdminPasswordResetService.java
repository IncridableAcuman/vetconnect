package com.vetconnect.identity.application;

import com.vetconnect.identity.application.dto.AdminUserDtos;
import com.vetconnect.identity.domain.PasswordResetToken;
import com.vetconnect.identity.domain.PasswordResetTokenRepository;
import com.vetconnect.identity.domain.RefreshTokenRepository;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.shared.audit.AdminAuditAction;
import com.vetconnect.shared.audit.AdminAuditEvent;
import com.vetconnect.shared.audit.AdminAuditPort;
import com.vetconnect.shared.audit.AdminAuditTargetType;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import com.vetconnect.shared.notification.NotificationEvent;
import com.vetconnect.shared.notification.NotificationPublisher;
import com.vetconnect.shared.security.CurrentUserProvider;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Admin-initiated password reset. Reuses the same single-use hashed token
 * domain and delivery channel as the self-service forgot-password flow.
 *
 * <p>The raw token is handed only to {@link PasswordResetDelivery}; it is
 * never returned in the API response and never logged. Completion uses the
 * existing public {@code POST /api/v1/auth/reset-password} endpoint, which
 * consumes the hash and revokes every refresh token of the account.</p>
 */
@Service
public class AdminPasswordResetService {

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final PasswordResetDelivery passwordResetDelivery;
    private final AdminAuditPort adminAuditPort;
    private final CurrentUserProvider currentUserProvider;
    private final Duration resetTokenTtl;
    private final NotificationPublisher notificationPublisher;

    /** Unit-test constructor without notification delivery. */
    public AdminPasswordResetService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordResetTokenRepository passwordResetTokenRepository,
            PasswordResetDelivery passwordResetDelivery,
            AdminAuditPort adminAuditPort,
            CurrentUserProvider currentUserProvider,
            Duration resetTokenTtl
    ) {
        this(userRepository, refreshTokenRepository, passwordResetTokenRepository,
                passwordResetDelivery, adminAuditPort, currentUserProvider, resetTokenTtl,
                NotificationPublisher.NO_OP);
    }

    @Autowired
    public AdminPasswordResetService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordResetTokenRepository passwordResetTokenRepository,
            PasswordResetDelivery passwordResetDelivery,
            AdminAuditPort adminAuditPort,
            CurrentUserProvider currentUserProvider,
            @Value("${vetconnect.security.password-reset.token-ttl:PT30M}")
            Duration resetTokenTtl,
            NotificationPublisher notificationPublisher
    ) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordResetTokenRepository = passwordResetTokenRepository;
        this.passwordResetDelivery = passwordResetDelivery;
        this.adminAuditPort = adminAuditPort;
        this.currentUserProvider = currentUserProvider;
        this.resetTokenTtl = resetTokenTtl;
        this.notificationPublisher = notificationPublisher;
    }

    @Transactional
    public AdminUserDtos.PasswordResetInitiationResponse initiateReset(UUID targetUserId) {
        UUID actorId = currentUserProvider.currentUserId();
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        // Same lock order as refresh/logout/password change: per-user advisory
        // lock first, then token rows.
        refreshTokenRepository.lockUser(target.getId());

        Instant now = Instant.now();
        Instant expiresAt = now.plus(resetTokenTtl);
        String rawToken = RefreshTokenGenerator.generateRawToken();
        String tokenHash = RefreshTokenGenerator.hash(rawToken);

        passwordResetTokenRepository.invalidateOutstandingForUser(target.getId(), now);
        passwordResetTokenRepository.save(
                PasswordResetToken.issue(target.getId(), tokenHash, expiresAt, now));

        // Delivery implementations receive the raw token exactly once; the
        // default no-op channel discards it when email delivery is not wired.
        passwordResetDelivery.deliver(target, rawToken);

        adminAuditPort.record(new AdminAuditEvent(
                actorId,
                AdminAuditTargetType.USER,
                target.getId(),
                AdminAuditAction.RESET_USER_PASSWORD,
                null,
                Map.of()
        ));
        notificationPublisher.publish(new NotificationEvent(
                target.getId(),
                "ADMIN_PASSWORD_RESET",
                "SECURITY",
                "Password reset requested",
                "An administrator started a password reset for your account. Use the reset instructions you received.",
                "USER",
                target.getId().toString(),
                null
        ));

        return new AdminUserDtos.PasswordResetInitiationResponse(target.getId(), expiresAt);
    }
}
