package com.vetconnect.identity.application;

import com.vetconnect.identity.application.dto.AccountSecurityDtos;
import com.vetconnect.identity.domain.PasswordResetToken;
import com.vetconnect.identity.domain.PasswordResetTokenRepository;
import com.vetconnect.identity.domain.RefreshTokenRepository;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.identity.domain.exception.IdentityErrors;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import com.vetconnect.shared.notification.NotificationEvent;
import com.vetconnect.shared.notification.NotificationPublisher;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Account credential lifecycle: authenticated password change and the
 * forgot/reset flow.
 *
 * <p>Every operation that can revoke sessions or reset tokens takes the same
 * per-user PostgreSQL advisory lock as refresh/logout before touching rows, so
 * concurrent password operations for one account serialize in a single lock
 * order. Raw passwords and raw reset tokens never leave this class: only BCrypt
 * hashes and SHA-256 token hashes are persisted.</p>
 */
@Service
public class AccountSecurityService {

    private static final Logger log = LoggerFactory.getLogger(AccountSecurityService.class);

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final PasswordResetDelivery passwordResetDelivery;
    private final Duration resetTokenTtl;
    private final NotificationPublisher notificationPublisher;

    /** Unit-test constructor without notification delivery. */
    public AccountSecurityService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordResetTokenRepository passwordResetTokenRepository,
            PasswordEncoder passwordEncoder,
            PasswordResetDelivery passwordResetDelivery,
            Duration resetTokenTtl
    ) {
        this(userRepository, refreshTokenRepository, passwordResetTokenRepository,
                passwordEncoder, passwordResetDelivery, resetTokenTtl, NotificationPublisher.NO_OP);
    }

    @Autowired
    public AccountSecurityService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordResetTokenRepository passwordResetTokenRepository,
            PasswordEncoder passwordEncoder,
            PasswordResetDelivery passwordResetDelivery,
            @Value("${vetconnect.security.password-reset.token-ttl:PT30M}")
            Duration resetTokenTtl,
            NotificationPublisher notificationPublisher
    ) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordResetTokenRepository = passwordResetTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.passwordResetDelivery = passwordResetDelivery;
        this.resetTokenTtl = resetTokenTtl;
        this.notificationPublisher = notificationPublisher;
    }

    /**
     * Changes the authenticated user's password after verifying the current
     * one. Ownership comes exclusively from the security context. All refresh
     * tokens (every device) and outstanding reset links are revoked; the
     * short-lived access token already issued remains valid until it expires.
     */
    @Transactional
    public void changePassword(UUID userId, AccountSecurityDtos.ChangePasswordCommand command) {
        if (!command.newPassword().equals(command.confirmPassword())) {
            throw IdentityErrors.passwordConfirmationMismatch();
        }

        refreshTokenRepository.lockUser(userId);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        if (!passwordEncoder.matches(command.currentPassword(), user.getPasswordHash())) {
            throw IdentityErrors.invalidCurrentPassword();
        }

        user.changePasswordHash(passwordEncoder.encode(command.newPassword()));
        userRepository.save(user);

        Instant now = Instant.now();
        passwordResetTokenRepository.invalidateOutstandingForUser(userId, now);
        refreshTokenRepository.revokeAllForUser(userId, now);
        notificationPublisher.publish(new NotificationEvent(
                userId,
                "PASSWORD_CHANGED",
                "SECURITY",
                "Password changed",
                "Your password was changed successfully. If this was not you, contact support.",
                "USER",
                userId.toString(),
                null
        ));
    }

    /**
     * Starts password recovery. The response is always the same for a known or
     * unknown address: only the caller's uniform 204 can be observed. A token is
     * generated (and hashed) in both cases so the code path does not branch on
     * account existence before the database lookup.
     */
    @Transactional
    public void forgotPassword(AccountSecurityDtos.ForgotPasswordCommand command) {
        String email = command.email().trim().toLowerCase(Locale.ROOT);
        String rawToken = RefreshTokenGenerator.generateRawToken();
        String tokenHash = RefreshTokenGenerator.hash(rawToken);

        userRepository.findByEmailIgnoreCase(email).ifPresent(user -> {
            refreshTokenRepository.lockUser(user.getId());
            Instant now = Instant.now();
            passwordResetTokenRepository.invalidateOutstandingForUser(user.getId(), now);
            passwordResetTokenRepository.save(PasswordResetToken.issue(
                    user.getId(), tokenHash, now.plus(resetTokenTtl), now));
            try {
                passwordResetDelivery.deliver(user, rawToken);
            } catch (RuntimeException ex) {
                // A delivery outage must not turn into an account-existence
                // oracle (500 for a known address, 204 for an unknown one).
                // The token row stays so an operator can retry; neither the
                // exception message nor the token is logged.
                log.warn("Password reset delivery failed ({}); request still acknowledged",
                        ex.getClass().getSimpleName());
            }
        });
    }

    /**
     * Completes password recovery with a single-use token. Unknown, expired and
     * consumed tokens all produce the same error. The token row and the account
     * are serialized by the advisory lock, so two concurrent requests with one
     * token cannot both succeed.
     */
    @Transactional
    public void resetPassword(AccountSecurityDtos.ResetPasswordCommand command) {
        if (!command.newPassword().equals(command.confirmPassword())) {
            throw IdentityErrors.passwordConfirmationMismatch();
        }

        String tokenHash = RefreshTokenGenerator.hash(command.token());
        UUID userId = passwordResetTokenRepository.findUserIdByTokenHash(tokenHash)
                .orElseThrow(IdentityErrors::invalidPasswordResetToken);

        refreshTokenRepository.lockUser(userId);

        PasswordResetToken token = passwordResetTokenRepository
                .findByTokenHashForUpdate(tokenHash)
                .orElseThrow(IdentityErrors::invalidPasswordResetToken);

        Instant now = Instant.now();
        if (!token.isUsable(now)) {
            throw IdentityErrors.invalidPasswordResetToken();
        }

        User user = userRepository.findById(userId)
                .orElseThrow(IdentityErrors::invalidPasswordResetToken);

        user.changePasswordHash(passwordEncoder.encode(command.newPassword()));
        userRepository.save(user);

        token.consume(now);
        passwordResetTokenRepository.save(token);
        passwordResetTokenRepository.invalidateOutstandingForUser(userId, now);
        refreshTokenRepository.revokeAllForUser(userId, now);
        notificationPublisher.publish(new NotificationEvent(
                userId,
                "PASSWORD_RESET",
                "SECURITY",
                "Password reset",
                "Your password was reset successfully.",
                "USER",
                userId.toString(),
                null
        ));
    }
}
