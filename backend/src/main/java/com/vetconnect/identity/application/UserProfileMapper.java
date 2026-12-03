package com.vetconnect.identity.application;

import com.vetconnect.identity.application.dto.AuthDtos;
import com.vetconnect.identity.domain.User;
import java.util.List;

/**
 * Maps {@link User} aggregates to API response contracts.
 */
public final class UserProfileMapper {

    private UserProfileMapper() {
    }

    public static AuthDtos.UserProfileResponse toProfile(User user) {
        return new AuthDtos.UserProfileResponse(
                user.getId(),
                user.getPhoneNumber(),
                user.getEmail(),
                user.getFirstName(),
                user.getLastName(),
                user.getAccountStatus().name(),
                List.copyOf(user.roleNames()),
                user.getCreatedAt(),
                user.getUpdatedAt()
        );
    }
}
