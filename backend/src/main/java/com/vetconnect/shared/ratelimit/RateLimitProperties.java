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
        Policy publicSearch,
        AccountLogin accountLogin
) {

    public RateLimitProperties {
        auth = auth == null ? new Policy(10, Duration.ofMinutes(1)) : auth;
        refresh = refresh == null ? new Policy(30, Duration.ofMinutes(1)) : refresh;
        upload = upload == null ? new Policy(20, Duration.ofMinutes(1)) : upload;
        publicSearch = publicSearch == null ? new Policy(120, Duration.ofMinutes(1)) : publicSearch;
        accountLogin = accountLogin == null ? new AccountLogin(null, null, null, null, null, null) : accountLogin;
    }

    public record Policy(int requests, Duration window) {

        public Policy {
            requests = requests <= 0 ? 10 : requests;
            window = (window == null || window.isZero() || window.isNegative())
                    ? Duration.ofMinutes(1)
                    : window;
        }
    }

    /**
     * Account-level login throttling, layered on top of the per-IP {@code auth}
     * policy (which is unchanged). Failures are counted per hashed login
     * identifier in PostgreSQL, so the counter is consistent across backend
     * instances. Locks escalate (5m, 15m, then a capped 60m) and decay after
     * 24h without a lockout; attempts during a lock neither extend it nor
     * increment the counter, so throttling cannot be turned into a permanent
     * account blockade.
     */
    public record AccountLogin(
            Integer maxFailures,
            Duration window,
            Duration escalationWindow,
            Duration firstLockDuration,
            Duration secondLockDuration,
            Duration subsequentLockDuration
    ) {

        public AccountLogin {
            maxFailures = maxFailures == null || maxFailures <= 0 ? 5 : maxFailures;
            window = positiveOrDefault(window, Duration.ofMinutes(15));
            escalationWindow = positiveOrDefault(escalationWindow, Duration.ofHours(24));
            firstLockDuration = positiveOrDefault(firstLockDuration, Duration.ofMinutes(5));
            secondLockDuration = positiveOrDefault(secondLockDuration, Duration.ofMinutes(15));
            subsequentLockDuration = positiveOrDefault(subsequentLockDuration, Duration.ofMinutes(60));
        }

        private static Duration positiveOrDefault(Duration value, Duration fallback) {
            return value == null || value.isZero() || value.isNegative() ? fallback : value;
        }
    }
}
