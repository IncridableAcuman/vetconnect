package com.vetconnect.identity.application;

import com.vetconnect.identity.api.UserModerationPort;
import com.vetconnect.identity.domain.AccountStatus;
import com.vetconnect.identity.domain.RefreshTokenRepository;
import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.identity.domain.exception.IdentityErrors;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import com.vetconnect.shared.notification.NotificationEvent;
import com.vetconnect.shared.notification.NotificationPublisher;
import java.time.Instant;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Owns the account-level block/unblock transaction. The target account is read
 * under a row lock so concurrent moderation requests serialize on the status
 * transition; the surrounding transaction (started by the Moderation
 * orchestration) also covers token revocation and owner-content suspension.
 */
@Service
public class UserModerationService implements UserModerationPort {

    /**
     * Upper bound on how long a moderation request waits for the account row
     * lock. Exceeding it surfaces as a conflict instead of an unbounded hang.
     */
    private static final String LOCK_TIMEOUT = "5s";

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final JdbcTemplate jdbcTemplate;
    private final NotificationPublisher notificationPublisher;

    /** Unit-test constructor without notification delivery. */
    public UserModerationService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            JdbcTemplate jdbcTemplate
    ) {
        this(userRepository, refreshTokenRepository, jdbcTemplate, NotificationPublisher.NO_OP);
    }

    @Autowired
    public UserModerationService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            JdbcTemplate jdbcTemplate,
            NotificationPublisher notificationPublisher
    ) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.notificationPublisher = notificationPublisher;
    }

    @Override
    @Transactional
    public void blockUser(UUID targetId, UUID actorId, String reason) {
        applyLockTimeout();
        User user = lockTarget(targetId);
        requireNotSelf(targetId, actorId);
        requireNotAdmin(user);
        if (user.getAccountStatus() != AccountStatus.ACTIVE) {
            throw IdentityErrors.invalidUserStateTransition();
        }
        user.changeAccountStatus(AccountStatus.BLOCKED);
        userRepository.save(user);
        refreshTokenRepository.revokeAllForUser(targetId, Instant.now());
        notificationPublisher.publish(new NotificationEvent(
                targetId,
                "ACCOUNT_BLOCKED",
                "ACCOUNT",
                "Account blocked",
                "Your account has been blocked by an administrator.",
                "USER",
                targetId.toString(),
                "/profile"
        ));
    }

    @Override
    @Transactional
    public void unblockUser(UUID targetId, UUID actorId, String reason) {
        applyLockTimeout();
        User user = lockTarget(targetId);
        if (user.getAccountStatus() != AccountStatus.BLOCKED) {
            throw IdentityErrors.invalidUserStateTransition();
        }
        user.changeAccountStatus(AccountStatus.ACTIVE);
        userRepository.save(user);
        notificationPublisher.publish(new NotificationEvent(
                targetId,
                "ACCOUNT_UNBLOCKED",
                "ACCOUNT",
                "Account unblocked",
                "Your account has been unblocked. You can sign in again.",
                "USER",
                targetId.toString(),
                "/profile"
        ));
    }

    private User lockTarget(UUID targetId) {
        return userRepository.findByIdForUpdate(targetId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private static void requireNotSelf(UUID targetId, UUID actorId) {
        if (targetId.equals(actorId)) {
            throw IdentityErrors.cannotBlockSelf();
        }
    }

    private static void requireNotAdmin(User user) {
        if (user.hasRole(RoleName.ADMIN)) {
            throw IdentityErrors.adminAccountProtected();
        }
    }

    private void applyLockTimeout() {
        // SET LOCAL is scoped to the current transaction and applies to the
        // row lock acquired below.
        jdbcTemplate.execute("SET LOCAL lock_timeout = '" + LOCK_TIMEOUT + "'");
    }
}
