package com.vetconnect.identity.application;

import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Periodic refresh-token cleanup. Disabled by default
 * ({@code vetconnect.security.refresh-cleanup.enabled} must be set to
 * {@code true} by operations); the underlying service is idempotent and
 * batched, so enabling it never races login/refresh/logout traffic.
 */
@Component
@ConditionalOnProperty(
        prefix = "vetconnect.security.refresh-cleanup",
        name = "enabled",
        havingValue = "true",
        matchIfMissing = false)
public class RefreshTokenCleanupScheduler {

    private static final Logger log = LoggerFactory.getLogger(RefreshTokenCleanupScheduler.class);

    private final RefreshTokenCleanupService cleanupService;

    public RefreshTokenCleanupScheduler(RefreshTokenCleanupService cleanupService) {
        this.cleanupService = cleanupService;
    }

    @Scheduled(
            fixedDelayString = "${vetconnect.security.refresh-cleanup.interval:PT24H}",
            initialDelayString = "${vetconnect.security.refresh-cleanup.initial-delay:PT10M}")
    public void cleanup() {
        try {
            cleanupService.cleanupExpired(Instant.now());
        } catch (RuntimeException ex) {
            log.warn("refresh-token cleanup failed; will retry on the next run", ex);
        }
    }
}
