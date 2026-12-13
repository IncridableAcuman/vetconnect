package com.vetconnect.identity.domain;

import java.time.Instant;
import java.util.Optional;

/**
 * Persistence port for account-level login throttling state. Implementations
 * must make concurrent increments for the same account serialize (the caller
 * relies on row-level locking after an atomic insert-if-absent).
 */
public interface AccountLoginThrottleRepository {

    /**
     * Atomically creates an empty throttle row if none exists. Safe to call
     * concurrently for the same key; exactly one caller creates the row.
     */
    void insertIfAbsent(String accountKey, Instant now);

    Optional<AccountLoginThrottle> findByAccountKey(String accountKey);

    /**
     * Loads the row with a write lock for the caller's transaction so parallel
     * failure recording for one account cannot lose increments.
     */
    Optional<AccountLoginThrottle> findByAccountKeyForUpdate(String accountKey);

    AccountLoginThrottle save(AccountLoginThrottle throttle);

    /**
     * Deletes the row; used to reset all throttling state after a successful
     * login. Idempotent.
     */
    void deleteByAccountKey(String accountKey);
}
