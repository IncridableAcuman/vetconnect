package com.vetconnect.identity.application;

import com.vetconnect.identity.domain.RefreshTokenRepository;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Batched cleanup of refresh tokens belonging to dead families.
 *
 * <p>A family is dead when its absolute expiry ({@code family_expires_at})
 * is older than the retention grace. Only then are its tokens deleted:
 * every token of a live family is retained, which preserves reuse
 * detection for revoked ancestors of still-active sessions. Deletion runs
 * in short per-batch transactions (one {@code DELETE ... LIMIT} statement
 * each), so no long transaction or table lock is held and concurrent
 * refresh/logout traffic is unaffected. The operation is idempotent —
 * re-running after completion deletes zero rows.
 */
@Service
public class RefreshTokenCleanupService {

    private static final Logger log = LoggerFactory.getLogger(RefreshTokenCleanupService.class);

    private final RefreshTokenRepository refreshTokenRepository;
    private final RefreshTokenCleanupProperties properties;
    private final TransactionTemplate transactions;

    public RefreshTokenCleanupService(
            RefreshTokenRepository refreshTokenRepository,
            RefreshTokenCleanupProperties properties,
            PlatformTransactionManager transactionManager
    ) {
        this.refreshTokenRepository = refreshTokenRepository;
        this.properties = properties;
        this.transactions = new TransactionTemplate(transactionManager);
    }

    /**
     * Deletes all expired-family tokens in batches.
     *
     * @return total number of deleted token rows
     */
    public int cleanupExpired(Instant now) {
        Instant cutoff = now.minus(properties.retentionGrace());
        int total = 0;
        int deleted;
        do {
            final int batchSize = properties.batchSize();
            Integer batchDeleted = transactions.execute(
                    status -> refreshTokenRepository.deleteExpiredFamilies(cutoff, batchSize));
            deleted = batchDeleted == null ? 0 : batchDeleted;
            total += deleted;
        } while (deleted >= properties.batchSize());
        if (total > 0) {
            log.info("refresh-token cleanup deleted {} expired-family tokens", total);
        }
        return total;
    }
}
