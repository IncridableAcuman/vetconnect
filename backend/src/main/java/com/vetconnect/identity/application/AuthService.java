package com.vetconnect.identity.application;

import com.vetconnect.identity.application.dto.AuthDtos;
import com.vetconnect.identity.domain.RefreshToken;
import com.vetconnect.identity.domain.RefreshTokenRepository;
import com.vetconnect.identity.domain.Role;
import com.vetconnect.identity.domain.RoleName;
import com.vetconnect.identity.domain.RoleRepository;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.identity.domain.UzbekPhoneNumber;
import com.vetconnect.identity.domain.exception.IdentityErrors;
import com.vetconnect.shared.exception.BusinessException;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Owns the authentication lifecycle: registration, login, refresh token rotation
 * with family-wide reuse detection, and logout.
 */
@Service
public class AuthService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final LoginThrottlingService loginThrottlingService;
    private final String timingEqualizationHash;

    public AuthService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            LoginThrottlingService loginThrottlingService
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.loginThrottlingService = loginThrottlingService;
        this.timingEqualizationHash = passwordEncoder.encode("timing-equalization-only");
    }

    @Transactional
    public AuthSession register(AuthDtos.RegisterCommand command) {
        String phoneNumber = UzbekPhoneNumber.of(command.phoneNumber()).value();
        String email = normalizeEmail(command.email());

        if (userRepository.existsByPhoneNumber(phoneNumber)) {
            throw IdentityErrors.duplicatePhoneNumber();
        }
        if (email != null && userRepository.existsByEmailIgnoreCase(email)) {
            throw IdentityErrors.duplicateEmail();
        }

        Role userRole = roleRepository.findByName(RoleName.USER)
                .orElseThrow(IdentityErrors::roleConfigurationMissing);

        User user = User.register(
                phoneNumber,
                email,
                passwordEncoder.encode(command.password()),
                command.firstName().trim(),
                command.lastName().trim()
        );
        user.assignRole(userRole);
        userRepository.save(user);

        return issueSession(user);
    }

    /**
     * Authenticates credentials without revealing whether the phone number exists.
     */
    @Transactional
    public AuthSession login(AuthDtos.LoginCommand command) {
        String phoneNumber;
        try {
            phoneNumber = UzbekPhoneNumber.of(command.phoneNumber()).value();
        } catch (BusinessException ex) {
            // Malformed identifiers count toward throttling under a hash of the
            // raw input, exactly like well-formed unknown numbers, and still
            // cost one bcrypt verification so responses stay uniform.
            passwordEncoder.matches(command.password(), timingEqualizationHash);
            String submittedIdentifier = command.phoneNumber() == null ? "" : command.phoneNumber().trim();
            loginThrottlingService.recordFailure(LoginThrottlingService.accountKey(submittedIdentifier));
            throw IdentityErrors.invalidCredentials();
        }

        String accountKey = LoginThrottlingService.accountKey(phoneNumber);

        // Locked accounts are rejected before any password verdict, with the
        // same generic error (and the same bcrypt cost) as a wrong password,
        // whether or not the account exists. The per-IP limiter in
        // RateLimitFilter still applies independently, before this method.
        if (loginThrottlingService.isLocked(accountKey)) {
            passwordEncoder.matches(command.password(), timingEqualizationHash);
            throw IdentityErrors.invalidCredentials();
        }

        User user = userRepository.findByPhoneNumber(phoneNumber).orElse(null);
        if (user == null) {
            passwordEncoder.matches(command.password(), timingEqualizationHash);
            loginThrottlingService.recordFailure(accountKey);
            throw IdentityErrors.invalidCredentials();
        }
        if (!passwordEncoder.matches(command.password(), user.getPasswordHash())) {
            loginThrottlingService.recordFailure(accountKey);
            throw IdentityErrors.invalidCredentials();
        }
        if (!user.isActive()) {
            throw IdentityErrors.accountBlocked();
        }

        loginThrottlingService.recordSuccess(accountKey);
        return issueSession(user);
    }

    /**
     * Rotates a refresh token. Replaying a consumed token revokes the entire token
     * family. Business failures are intentionally not rolled back because the
     * revocation performed before the exception must persist.
     */
    @Transactional(noRollbackFor = BusinessException.class)
    public AuthSession refresh(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw IdentityErrors.invalidRefreshToken();
        }

        String tokenHash = RefreshTokenGenerator.hash(rawRefreshToken);
        // Lock order is identical in every token operation: user advisory lock,
        // then row locks. The owner is read as a scalar projection so the
        // subsequent locking query is not served from a stale persistence context.
        UUID userId = refreshTokenRepository.findUserIdByTokenHash(tokenHash)
                .orElseThrow(IdentityErrors::invalidRefreshToken);
        refreshTokenRepository.lockUser(userId);

        // Row-level lock: concurrent rotations of the same token serialize here.
        // The second transaction sees the committed revokedAt and is handled as
        // reuse instead of minting a second valid descendant.
        RefreshToken current = refreshTokenRepository.findByTokenHashForUpdate(tokenHash)
                .orElseThrow(IdentityErrors::invalidRefreshToken);

        Instant now = Instant.now();

        if (current.isRevoked()) {
            refreshTokenRepository.revokeFamily(current.getFamilyId(), now);
            throw IdentityErrors.refreshTokenReuseDetected();
        }

        if (current.isExpired(now)) {
            current.revoke(now, null);
            refreshTokenRepository.save(current);
            throw IdentityErrors.invalidRefreshToken();
        }

        // Absolute session lifetime: rotation inherits the family's expiry and
        // never extends it, so a session dies at familyExpiresAt no matter how
        // often it rotates. The whole family is revoked (all descendants share
        // the same absolute expiry).
        if (current.isFamilyExpired(now)) {
            refreshTokenRepository.revokeFamily(current.getFamilyId(), now);
            throw IdentityErrors.invalidRefreshToken();
        }

        User user = userRepository.findById(current.getUserId())
                .orElseThrow(IdentityErrors::invalidRefreshToken);

        if (!user.isActive()) {
            refreshTokenRepository.revokeAllForUser(user.getId(), now);
            throw IdentityErrors.accountBlocked();
        }

        String rawReplacement = RefreshTokenGenerator.generateRawToken();
        Instant replacementExpiresAt = now.plus(jwtService.refreshTokenTtl());
        if (replacementExpiresAt.isAfter(current.getFamilyExpiresAt())) {
            replacementExpiresAt = current.getFamilyExpiresAt();
        }
        RefreshToken replacement = RefreshToken.issue(
                user.getId(),
                RefreshTokenGenerator.hash(rawReplacement),
                current.getFamilyId(),
                replacementExpiresAt,
                current.getFamilyExpiresAt(),
                now
        );
        refreshTokenRepository.save(replacement);

        current.revoke(now, replacement.getId());
        refreshTokenRepository.save(current);

        return new AuthSession(
                jwtService.generateAccessToken(user.getId(), user.roleNames()),
                jwtService.accessTokenTtlSeconds(),
                UserProfileMapper.toProfile(user),
                rawReplacement,
                replacement.getExpiresAt()
        );
    }

    /**
     * Revokes the presented token's entire family. It takes the same per-user
     * advisory lock as {@link #refresh} before touching rows, so logout and
     * rotation serialize to a consistent committed state: a descendant can
     * neither survive nor be resurrected, and two concurrent logouts cannot
     * deadlock. Idempotent: unknown, blank or already-revoked tokens are a
     * no-op, and other families of the same user are untouched. The endpoint
     * contract (always 204) is unchanged.
     */
    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        refreshTokenRepository
                .findByTokenHash(RefreshTokenGenerator.hash(rawRefreshToken))
                .ifPresent(token -> {
                    refreshTokenRepository.lockUser(token.getUserId());
                    refreshTokenRepository.revokeFamily(token.getFamilyId(), Instant.now());
                });
    }

    private AuthSession issueSession(User user) {
        Instant now = Instant.now();
        String rawRefreshToken = RefreshTokenGenerator.generateRawToken();
        // A family is born with an absolute deadline. The sliding expiry of the
        // first token is capped by it, and every rotation inherits it unchanged.
        Instant familyExpiresAt = now.plus(jwtService.absoluteRefreshTtl());
        Instant expiresAt = now.plus(jwtService.refreshTokenTtl());
        if (expiresAt.isAfter(familyExpiresAt)) {
            expiresAt = familyExpiresAt;
        }
        RefreshToken refreshToken = RefreshToken.issue(
                user.getId(),
                RefreshTokenGenerator.hash(rawRefreshToken),
                UUID.randomUUID(),
                expiresAt,
                familyExpiresAt,
                now
        );
        refreshTokenRepository.save(refreshToken);

        return new AuthSession(
                jwtService.generateAccessToken(user.getId(), user.roleNames()),
                jwtService.accessTokenTtlSeconds(),
                UserProfileMapper.toProfile(user),
                rawRefreshToken,
                refreshToken.getExpiresAt()
        );
    }

    private String normalizeEmail(String email) {
        if (email == null || email.isBlank()) {
            return null;
        }
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
