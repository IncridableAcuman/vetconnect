package com.vetconnect.identity.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Duration;
import java.time.Instant;

/**
 * Per-account login failure counter backing account-level throttling.
 *
 * <p>The key is the SHA-256 hex of the normalized phone number (the login
 * identifier), never the raw phone or email, so no personal identifier is
 * stored in this table. Rows exist only for identifiers with recorded
 * failures; a successful login deletes the row.
 */
@Entity
@Table(name = "login_throttles")
public class AccountLoginThrottle {

    @Id
    @Column(name = "account_key", nullable = false, updatable = false, length = 64)
    private String accountKey;

    @Column(name = "failed_attempts", nullable = false)
    private int failedAttempts;

    @Column(name = "first_failure_at", nullable = false)
    private Instant firstFailureAt;

    @Column(name = "locked_until")
    private Instant lockedUntil;

    @Column(name = "consecutive_lockouts", nullable = false)
    private int consecutiveLockouts;

    @Column(name = "last_lockout_at")
    private Instant lastLockoutAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected AccountLoginThrottle() {
    }

    private AccountLoginThrottle(String accountKey, Instant now) {
        this.accountKey = accountKey;
        this.failedAttempts = 0;
        this.firstFailureAt = now;
        this.consecutiveLockouts = 0;
        this.updatedAt = now;
    }

    public static AccountLoginThrottle create(String accountKey, Instant now) {
        return new AccountLoginThrottle(accountKey, now);
    }

    public boolean isLocked(Instant now) {
        return lockedUntil != null && lockedUntil.isAfter(now);
    }

    /**
     * Records one failed attempt. Failures during an active lock are ignored
     * (no extension, no increment) so an attacker cannot prolong a lockout
     * indefinitely; the counter window restarts after {@code window} of
     * quiet, and escalation memory decays after {@code escalationWindow}
     * without a lockout.
     */
    public void recordFailure(
            Instant now,
            int maxFailures,
            Duration window,
            Duration escalationWindow,
            Duration firstLockDuration,
            Duration secondLockDuration,
            Duration subsequentLockDuration
    ) {
        if (isLocked(now)) {
            return;
        }
        if (lastLockoutAt == null || lastLockoutAt.plus(escalationWindow).isBefore(now)) {
            consecutiveLockouts = 0;
        }
        if (firstFailureAt.plus(window).isBefore(now)) {
            failedAttempts = 0;
            firstFailureAt = now;
        }
        failedAttempts++;
        updatedAt = now;
        if (failedAttempts >= maxFailures) {
            consecutiveLockouts++;
            Duration lockDuration = consecutiveLockouts <= 1
                    ? firstLockDuration
                    : consecutiveLockouts == 2 ? secondLockDuration : subsequentLockDuration;
            lockedUntil = now.plus(lockDuration);
            lastLockoutAt = now;
            failedAttempts = 0;
            firstFailureAt = now;
        }
    }

    public String getAccountKey() {
        return accountKey;
    }

    public int getFailedAttempts() {
        return failedAttempts;
    }

    public Instant getFirstFailureAt() {
        return firstFailureAt;
    }

    public Instant getLockedUntil() {
        return lockedUntil;
    }

    public int getConsecutiveLockouts() {
        return consecutiveLockouts;
    }

    public Instant getLastLockoutAt() {
        return lastLockoutAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
