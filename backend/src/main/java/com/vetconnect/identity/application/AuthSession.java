package com.vetconnect.identity.application;

import com.vetconnect.identity.application.dto.AuthDtos;
import java.time.Instant;
import java.util.UUID;

/**
 * Result of a successful authentication or refresh: access token, public profile,
 * and the raw refresh token that must travel only in the HttpOnly cookie.
 */
public record AuthSession(
        String accessToken,
        long expiresInSeconds,
        AuthDtos.UserProfileResponse user,
        String rawRefreshToken,
        Instant refreshTokenExpiresAt
) {
}
