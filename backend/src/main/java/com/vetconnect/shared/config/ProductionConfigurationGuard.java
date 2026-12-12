package com.vetconnect.shared.config;

import jakarta.annotation.PostConstruct;
import java.net.URI;
import java.util.List;
import java.util.Locale;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Fail-closed validation for the {@code prod} profile.
 *
 * <p>The application no longer defaults to the {@code local} profile, but a
 * production deployment must also refuse obviously development-only values
 * (localhost CORS, wildcard origins, insecure or cross-site refresh cookies)
 * instead of starting with weakened settings.</p>
 */
@Component
@Profile("prod")
public class ProductionConfigurationGuard {

    private final AppProperties appProperties;

    public ProductionConfigurationGuard(AppProperties appProperties) {
        this.appProperties = appProperties;
    }

    @PostConstruct
    void validateOnStartup() {
        validate(appProperties);
    }

    static void validate(AppProperties appProperties) {
        List<String> origins = appProperties.cors().allowedOrigins();
        if (origins.isEmpty()) {
            throw new IllegalStateException(
                    "Production requires at least one explicit CORS origin (CORS_ALLOWED_ORIGINS).");
        }
        for (String origin : origins) {
            if (origin == null || origin.isBlank()) {
                throw new IllegalStateException(
                        "Production CORS origins must not contain blank entries.");
            }
            if ("*".equals(origin.trim())) {
                throw new IllegalStateException(
                        "Production must not use a wildcard CORS origin with credentials.");
            }
            if (isLocalhost(origin)) {
                throw new IllegalStateException(
                        "Production CORS origin must not be localhost: " + origin);
            }
        }

        AppProperties.Security.RefreshCookie cookie = appProperties.security().refreshCookie();
        if (!cookie.secure()) {
            throw new IllegalStateException(
                    "Production refresh cookie must be Secure (REFRESH_COOKIE_SECURE=true).");
        }
        String sameSite = cookie.sameSite() == null
                ? ""
                : cookie.sameSite().trim().toLowerCase(Locale.ROOT);
        if (!"lax".equals(sameSite) && !"strict".equals(sameSite)) {
            throw new IllegalStateException(
                    "Production refresh cookie SameSite must be Lax or Strict.");
        }
        if (cookie.path() == null || !cookie.path().startsWith("/")) {
            throw new IllegalStateException(
                    "Production refresh cookie path must be absolute.");
        }
    }

    private static boolean isLocalhost(String origin) {
        try {
            String host = URI.create(origin.trim()).getHost();
            if (host == null) {
                return false;
            }
            String normalized = host.toLowerCase(Locale.ROOT);
            return "localhost".equals(normalized)
                    || "127.0.0.1".equals(normalized)
                    || "::1".equals(normalized)
                    || "[::1]".equals(normalized);
        } catch (IllegalArgumentException ex) {
            throw new IllegalStateException("Invalid production CORS origin: " + origin);
        }
    }
}
