package com.vetconnect.identity.infrastructure.web;

import com.vetconnect.shared.config.AppProperties;
import java.time.Duration;
import java.time.Instant;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

/**
 * Creates the {@code HttpOnly} refresh cookie. The path is scoped to the auth
 * endpoints so the token is not sent with normal API requests.
 */
@Component
public class RefreshCookieFactory {

    private final AppProperties.Security.RefreshCookie cookieProperties;

    public RefreshCookieFactory(AppProperties appProperties) {
        this.cookieProperties = appProperties.security().refreshCookie();
    }

    public ResponseCookie create(String rawRefreshToken, Instant expiresAt) {
        Duration maxAge = Duration.between(Instant.now(), expiresAt);
        if (maxAge.isNegative()) {
            maxAge = Duration.ZERO;
        }
        return ResponseCookie.from(cookieProperties.name(), rawRefreshToken)
                .httpOnly(true)
                .secure(cookieProperties.secure())
                .path(cookieProperties.path())
                .sameSite(cookieProperties.sameSite())
                .maxAge(maxAge)
                .build();
    }

    public ResponseCookie clear() {
        return ResponseCookie.from(cookieProperties.name(), "")
                .httpOnly(true)
                .secure(cookieProperties.secure())
                .path(cookieProperties.path())
                .sameSite(cookieProperties.sameSite())
                .maxAge(Duration.ZERO)
                .build();
    }

    public String cookieName() {
        return cookieProperties.name();
    }
}
