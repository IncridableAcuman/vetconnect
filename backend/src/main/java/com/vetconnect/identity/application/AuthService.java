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
    private final String timingEqualizationHash;

    public AuthService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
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
            throw IdentityErrors.invalidCredentials();
        }

        User user = userRepository.findByPhoneNumber(phoneNumber).orElse(null);
        if (user == null) {
            passwordEncoder.matches(command.password(), timingEqualizationHash);
            throw IdentityErrors.invalidCredentials();
        }
        if (!passwordEncoder.matches(command.password(), user.getPasswordHash())) {
            throw IdentityErrors.invalidCredentials();
        }
        if (!user.isActive()) {
            throw IdentityErrors.accountBlocked();
        }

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

        // Row-level lock: concurrent rotations of the same token serialize here.
        // The second transaction sees the committed revokedAt and is handled as
        // reuse instead of minting a second valid descendant.
        RefreshToken current = refreshTokenRepository
                .findByTokenHashForUpdate(RefreshTokenGenerator.hash(rawRefreshToken))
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

        User user = userRepository.findById(current.getUserId())
                .orElseThrow(IdentityErrors::invalidRefreshToken);

        if (!user.isActive()) {
            refreshTokenRepository.revokeAllForUser(user.getId(), now);
            throw IdentityErrors.accountBlocked();
        }

        String rawReplacement = RefreshTokenGenerator.generateRawToken();
        RefreshToken replacement = RefreshToken.issue(
                user.getId(),
                RefreshTokenGenerator.hash(rawReplacement),
                current.getFamilyId(),
                now.plus(jwtService.refreshTokenTtl()),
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

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        refreshTokenRepository
                .findByTokenHash(RefreshTokenGenerator.hash(rawRefreshToken))
                .ifPresent(token -> {
                    if (!token.isRevoked()) {
                        token.revoke(Instant.now(), null);
                        refreshTokenRepository.save(token);
                    }
                });
    }

    private AuthSession issueSession(User user) {
        Instant now = Instant.now();
        String rawRefreshToken = RefreshTokenGenerator.generateRawToken();
        RefreshToken refreshToken = RefreshToken.issue(
                user.getId(),
                RefreshTokenGenerator.hash(rawRefreshToken),
                UUID.randomUUID(),
                now.plus(jwtService.refreshTokenTtl()),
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
