package com.vetconnect.identity.application;

import com.vetconnect.identity.domain.AccountLoginThrottle;
import com.vetconnect.identity.domain.AccountLoginThrottleRepository;
import com.vetconnect.shared.ratelimit.RateLimitProperties;
import java.time.Instant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Account-level login throttling on top of the per-IP rate limiter.
 *
 * <p>State lives in PostgreSQL keyed by the SHA-256 of the normalized login
 * identifier, so counters are consistent across backend instances and
 * survive restarts. Every method runs in its own {@code REQUIRES_NEW}
 * transaction: a failed login must record its increment even though the
 * caller's transaction rolls back on the authentication exception, and a
 * successful login must clear the counter independently of the session
 * transaction.
 */
@Service
public class LoginThrottlingService {

    private final AccountLoginThrottleRepository repository;
    private final RateLimitProperties.AccountLogin policy;

    public LoginThrottlingService(
            AccountLoginThrottleRepository repository,
            RateLimitProperties rateLimitProperties
    ) {
        this.repository = repository;
        this.policy = rateLimitProperties.accountLogin();
    }

    /**
     * Hashes a login identifier for storage. The identifier itself (phone
     * number, and certainly any password) is never persisted or logged.
     */
    public static String accountKey(String normalizedIdentifier) {
        return RefreshTokenGenerator.hash(normalizedIdentifier);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW, readOnly = true)
    public boolean isLocked(String accountKey) {
        return repository.findByAccountKey(accountKey)
                .map(throttle -> throttle.isLocked(Instant.now()))
                .orElse(false);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFailure(String accountKey) {
        Instant now = Instant.now();
        repository.insertIfAbsent(accountKey, now);
        AccountLoginThrottle throttle = repository.findByAccountKeyForUpdate(accountKey)
                .orElseGet(() -> AccountLoginThrottle.create(accountKey, now));
        throttle.recordFailure(
                now,
                policy.maxFailures(),
                policy.window(),
                policy.escalationWindow(),
                policy.firstLockDuration(),
                policy.secondLockDuration(),
                policy.subsequentLockDuration());
        repository.save(throttle);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordSuccess(String accountKey) {
        repository.deleteByAccountKey(accountKey);
    }
}
