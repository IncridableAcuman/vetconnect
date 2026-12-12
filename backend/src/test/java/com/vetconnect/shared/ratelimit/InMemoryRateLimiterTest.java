package com.vetconnect.shared.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;

class InMemoryRateLimiterTest {

    private static final RateLimitProperties.Policy POLICY =
            new RateLimitProperties.Policy(2, Duration.ofMinutes(1));

    @Test
    void requestsBelowLimitAreAllowed() {
        InMemoryRateLimiter limiter = new InMemoryRateLimiter(fixedClock());

        assertThat(limiter.tryAcquire("ip", POLICY).allowed()).isTrue();
        assertThat(limiter.tryAcquire("ip", POLICY).allowed()).isTrue();
    }

    @Test
    void requestExceedingLimitIsRejectedWithRetryAfter() {
        InMemoryRateLimiter limiter = new InMemoryRateLimiter(fixedClock());

        limiter.tryAcquire("ip", POLICY);
        limiter.tryAcquire("ip", POLICY);
        InMemoryRateLimiter.Decision decision = limiter.tryAcquire("ip", POLICY);

        assertThat(decision.allowed()).isFalse();
        assertThat(decision.retryAfterSeconds()).isPositive();
        assertThat(decision.remaining()).isZero();
    }

    @Test
    void independentKeysHaveIndependentBuckets() {
        InMemoryRateLimiter limiter = new InMemoryRateLimiter(fixedClock());

        limiter.tryAcquire("a", POLICY);
        limiter.tryAcquire("a", POLICY);

        assertThat(limiter.tryAcquire("b", POLICY).allowed()).isTrue();
    }

    @Test
    void windowResetsAfterExpiry() {
        MutableClock clock = new MutableClock(Instant.parse("2026-01-01T00:00:00Z"));
        InMemoryRateLimiter limiter = new InMemoryRateLimiter(clock);

        limiter.tryAcquire("ip", POLICY);
        limiter.tryAcquire("ip", POLICY);
        assertThat(limiter.tryAcquire("ip", POLICY).allowed()).isFalse();

        clock.advance(Duration.ofMinutes(1));

        assertThat(limiter.tryAcquire("ip", POLICY).allowed()).isTrue();
    }

    private static Clock fixedClock() {
        return Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC);
    }

    private static final class MutableClock extends Clock {

        private final AtomicLong millis;

        private MutableClock(Instant start) {
            this.millis = new AtomicLong(start.toEpochMilli());
        }

        void advance(Duration duration) {
            millis.addAndGet(duration.toMillis());
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return Instant.ofEpochMilli(millis.get());
        }
    }
}
