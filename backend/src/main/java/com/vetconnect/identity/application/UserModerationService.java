package com.vetconnect.identity.application;

import com.vetconnect.identity.api.UserModerationPort;
import com.vetconnect.identity.domain.AccountStatus;
import com.vetconnect.identity.domain.RefreshTokenRepository;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Blocking and unblocking of accounts, invoked by the Moderation module.
 */
@Service
public class UserModerationService implements UserModerationPort {

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;

    public UserModerationService(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository
    ) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
    }

    @Override
    @Transactional
    public void blockUser(UUID userId) {
        User user = loadUser(userId);
        user.changeAccountStatus(AccountStatus.BLOCKED);
        userRepository.save(user);
        refreshTokenRepository.revokeAllForUser(userId, Instant.now());
    }

    @Override
    @Transactional
    public void unblockUser(UUID userId) {
        User user = loadUser(userId);
        user.changeAccountStatus(AccountStatus.ACTIVE);
        userRepository.save(user);
    }

    private User loadUser(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }
}
