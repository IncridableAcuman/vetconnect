package com.vetconnect.identity.application;

import com.vetconnect.identity.api.IdentityQueryPort;
import com.vetconnect.identity.api.IdentityUserSummary;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Read-only Identity queries exposed to other modules and the JWT filter.
 */
@Service
@Transactional(readOnly = true)
public class IdentityQueryService implements IdentityQueryPort {

    private final UserRepository userRepository;

    public IdentityQueryService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public Optional<IdentityUserSummary> findUserSummary(UUID userId) {
        return userRepository.findById(userId).map(this::toSummary);
    }

    @Override
    public boolean isUserActive(UUID userId) {
        return userRepository.findById(userId)
                .map(User::isActive)
                .orElse(false);
    }

    private IdentityUserSummary toSummary(User user) {
        return new IdentityUserSummary(
                user.getId(),
                user.getPhoneNumber(),
                user.getEmail(),
                user.getFirstName(),
                user.getLastName(),
                user.getAccountStatus().name(),
                List.copyOf(user.roleNames())
        );
    }
}
