package com.vetconnect.identity.application;

import com.vetconnect.identity.application.dto.AuthDtos;
import com.vetconnect.identity.application.dto.UserDtos;
import com.vetconnect.identity.domain.User;
import com.vetconnect.identity.domain.UserRepository;
import com.vetconnect.identity.domain.exception.IdentityErrors;
import com.vetconnect.shared.exception.ResourceNotFoundException;
import java.util.Locale;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Profile use cases always operate on the authenticated user ID resolved on the
 * server. No client-supplied user identifier is ever accepted.
 */
@Service
public class UserProfileService {

    private final UserRepository userRepository;

    public UserProfileService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public AuthDtos.UserProfileResponse getProfile(UUID userId) {
        return UserProfileMapper.toProfile(loadUser(userId));
    }

    @Transactional
    public AuthDtos.UserProfileResponse updateProfile(
            UUID userId,
            UserDtos.UpdateProfileCommand command
    ) {
        User user = loadUser(userId);
        String email = normalizeEmail(command.email());

        if (email != null) {
            userRepository.findByEmailIgnoreCase(email)
                    .filter(existing -> !existing.getId().equals(userId))
                    .ifPresent(existing -> {
                        throw IdentityErrors.duplicateEmail();
                    });
        }

        user.updateProfile(
                command.firstName().trim(),
                command.lastName().trim(),
                email
        );
        return UserProfileMapper.toProfile(userRepository.save(user));
    }

    private User loadUser(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private String normalizeEmail(String email) {
        if (email == null || email.isBlank()) {
            return null;
        }
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
