package com.vetconnect.shared.ratelimit;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configurable in-memory rate limits. Values are overridable per environment so
 * tests can lower them and production can tune them without a code change.
 *
 * <p>{@code trustedProxy} must only be enabled when the backend is unreachable
 * except through a single reverse proxy that appends the real client address to
 * {@code X-Forwarded-For}.</p>
 */
@ConfigurationProperties(prefix = "vetconnect.rate-limit")
public record RateLimitProperties(
        boolean enabled,
        boolean trustedProxy,
        Policy auth,
        Policy refresh,
        Policy upload,
        Policy publicSearch
) {

    public RateLimitProperties {
        auth = auth == null ? new Policy(10, Duration.ofMinutes(1)) : auth;
        refresh = refresh == null ? new Policy(30, Duration.ofMinutes(1)) : refresh;
        upload = upload == null ? new Policy(20, Duration.ofMinutes(1)) : upload;
        publicSearch = publicSearch == null ? new Policy(120, Duration.ofMinutes(1)) : publicSearch;
    }

    public record Policy(int requests, Duration window) {

        public Policy {
            requests = requests <= 0 ? 10 : requests;
            window = (window == null || window.isZero() || window.isNegative())
                    ? Duration.ofMinutes(1)
                    : window;
        }
    }
}
