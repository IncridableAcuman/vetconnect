package com.vetconnect.shared.ratelimit;

import java.time.Clock;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.stereotype.Component;

/**
 * Fixed-window, in-process rate limiter.
 *
 * <p>No external infrastructure is required. State is per backend instance, so
 * the Nginx edge remains the coarse network-level limiter while this layer adds
 * identity/account-aware limits. Entries are pruned opportunistically to keep
 * memory bounded under scanning traffic.</p>
 */
@Component
public class InMemoryRateLimiter {

    private static final int PRUNE_THRESHOLD = 50_000;

    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();
    private final Clock clock;

    public InMemoryRateLimiter() {
        this(Clock.systemUTC());
    }

    /**
     * Test seam: production uses the no-argument constructor (system UTC clock);
     * integration tests inject a fixed clock so a burst cannot straddle a
     * fixed-window boundary.
     */
    public InMemoryRateLimiter(Clock clock) {
        this.clock = clock;
    }

    public Decision tryAcquire(String key, RateLimitProperties.Policy policy) {
        long now = clock.millis();
        long windowMillis = Math.max(1, policy.window().toMillis());
        long windowStart = Math.floorDiv(now, windowMillis) * windowMillis;
        long windowEnd = windowStart + windowMillis;

        if (windows.size() > PRUNE_THRESHOLD) {
            windows.entrySet().removeIf(entry -> entry.getValue().windowEnd() <= now);
        }

        Window window = windows.compute(key, (ignored, existing) ->
                (existing == null || existing.windowStart() != windowStart)
                        ? new Window(windowStart, windowEnd, new AtomicInteger())
                        : existing);
        int used = window.count().incrementAndGet();
        boolean allowed = used <= policy.requests();
        long retryAfterSeconds = allowed
                ? 0
                : Math.max(1, (windowEnd - now + 999) / 1000);
        return new Decision(allowed, policy.requests(), Math.max(0, policy.requests() - used),
                retryAfterSeconds);
    }

    public record Decision(boolean allowed, int limit, int remaining, long retryAfterSeconds) {
    }

    private record Window(long windowStart, long windowEnd, AtomicInteger count) {
    }
}
