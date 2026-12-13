package com.vetconnect.identity.application;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Refresh-token cleanup settings. The scheduler is disabled by default and
 * must be enabled explicitly by operations
 * ({@code vetconnect.security.refresh-cleanup.enabled=true}); the cleanup
 * operation itself is idempotent and batched, so manual invocation via the
 * service is always safe.
 */
@ConfigurationProperties(prefix = "vetconnect.security.refresh-cleanup")
public record RefreshTokenCleanupProperties(
        boolean enabled,
        Duration retentionGrace,
        int batchSize,
        Duration interval,
        Duration initialDelay
) {

    public RefreshTokenCleanupProperties {
        retentionGrace = retentionGrace == null || retentionGrace.isNegative()
                ? Duration.ofDays(7)
                : retentionGrace;
        batchSize = batchSize <= 0 ? 500 : batchSize;
        interval = interval == null || interval.isZero() || interval.isNegative()
                ? Duration.ofHours(24)
                : interval;
        initialDelay = initialDelay == null || initialDelay.isNegative()
                ? Duration.ofMinutes(10)
                : initialDelay;
    }
}
