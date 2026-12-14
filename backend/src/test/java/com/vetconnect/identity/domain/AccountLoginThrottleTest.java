package com.vetconnect.identity.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;

/**
 * Phase C5.3.2 policy rules for progressive account lockout, independent of
 * persistence and the clock.
 */
class AccountLoginThrottleTest {

    private static final int MAX_FAILURES = 5;
    private static final Duration WINDOW = Duration.ofMinutes(15);
    private static final Duration ESCALATION_WINDOW = Duration.ofHours(24);
    private static final Duration FIRST_LOCK = Duration.ofMinutes(5);
    private static final Duration SECOND_LOCK = Duration.ofMinutes(15);
    private static final Duration SUBSEQUENT_LOCK = Duration.ofMinutes(60);
    private static final Instant T0 = Instant.parse("2026-12-13T10:00:00Z");

    @Test
    void locksAfterMaxFailuresAndIgnoresFailuresDuringLock() {
        AccountLoginThrottle throttle = AccountLoginThrottle.create("key", T0);

        fail(throttle, T0, MAX_FAILURES);

        assertThat(throttle.isLocked(T0.plusSeconds(1))).isTrue();
        assertThat(throttle.getLockedUntil()).isEqualTo(T0.plus(FIRST_LOCK));
        assertThat(throttle.getFailedAttempts()).isZero();
        assertThat(throttle.getConsecutiveLockouts()).isEqualTo(1);

        // Attempts during an active lock neither extend nor increment.
        throttle.recordFailure(T0.plusSeconds(30), MAX_FAILURES, WINDOW, ESCALATION_WINDOW,
                FIRST_LOCK, SECOND_LOCK, SUBSEQUENT_LOCK);
        assertThat(throttle.getLockedUntil()).isEqualTo(T0.plus(FIRST_LOCK));
        assertThat(throttle.getConsecutiveLockouts()).isEqualTo(1);
        assertThat(throttle.getFailedAttempts()).isZero();

        assertThat(throttle.isLocked(T0.plus(FIRST_LOCK).plusSeconds(1))).isFalse();
    }

    @Test
    void escalatesLockDurationForRepeatedLockouts() {
        AccountLoginThrottle throttle = AccountLoginThrottle.create("key", T0);
        fail(throttle, T0, MAX_FAILURES);
        assertThat(throttle.getLockedUntil()).isEqualTo(T0.plus(FIRST_LOCK));

        Instant secondRound = T0.plus(FIRST_LOCK).plusSeconds(1);
        fail(throttle, secondRound, MAX_FAILURES);
        assertThat(throttle.getConsecutiveLockouts()).isEqualTo(2);
        assertThat(throttle.getLockedUntil()).isEqualTo(secondRound.plus(SECOND_LOCK));

        Instant thirdRound = secondRound.plus(SECOND_LOCK).plusSeconds(1);
        fail(throttle, thirdRound, MAX_FAILURES);
        assertThat(throttle.getConsecutiveLockouts()).isEqualTo(3);
        assertThat(throttle.getLockedUntil()).isEqualTo(thirdRound.plus(SUBSEQUENT_LOCK));

        // Further lockouts are capped at the subsequent duration.
        Instant fourthRound = thirdRound.plus(SUBSEQUENT_LOCK).plusSeconds(1);
        fail(throttle, fourthRound, MAX_FAILURES);
        assertThat(throttle.getLockedUntil()).isEqualTo(fourthRound.plus(SUBSEQUENT_LOCK));
    }

    @Test
    void failureWindowResetsAfterQuietPeriod() {
        AccountLoginThrottle throttle = AccountLoginThrottle.create("key", T0);
        fail(throttle, T0, MAX_FAILURES - 1);
        assertThat(throttle.isLocked(T0)).isFalse();

        Instant afterWindow = T0.plus(WINDOW).plusSeconds(1);
        throttle.recordFailure(afterWindow, MAX_FAILURES, WINDOW, ESCALATION_WINDOW,
                FIRST_LOCK, SECOND_LOCK, SUBSEQUENT_LOCK);

        assertThat(throttle.isLocked(afterWindow)).isFalse();
        assertThat(throttle.getFailedAttempts()).isEqualTo(1);
        assertThat(throttle.getFirstFailureAt()).isEqualTo(afterWindow);
    }

    @Test
    void escalationMemoryDecaysAfterQuietPeriod() {
        AccountLoginThrottle throttle = AccountLoginThrottle.create("key", T0);
        fail(throttle, T0, MAX_FAILURES);
        assertThat(throttle.getConsecutiveLockouts()).isEqualTo(1);

        Instant afterEscalation = T0.plus(ESCALATION_WINDOW).plusSeconds(1);
        fail(throttle, afterEscalation, MAX_FAILURES);

        assertThat(throttle.getConsecutiveLockouts()).as("memory reset").isEqualTo(1);
        assertThat(throttle.getLockedUntil()).isEqualTo(afterEscalation.plus(FIRST_LOCK));
    }

    private void fail(AccountLoginThrottle throttle, Instant at, int count) {
        for (int i = 0; i < count; i++) {
            throttle.recordFailure(at, MAX_FAILURES, WINDOW, ESCALATION_WINDOW,
                    FIRST_LOCK, SECOND_LOCK, SUBSEQUENT_LOCK);
        }
    }
}
