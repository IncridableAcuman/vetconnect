package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.RefreshToken;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SpringDataRefreshTokenRepository extends JpaRepository<RefreshToken, UUID> {

    Optional<RefreshToken> findByTokenHash(String tokenHash);

    @Query("select token.userId from RefreshToken token where token.tokenHash = :tokenHash")
    Optional<UUID> findUserIdByTokenHash(@Param("tokenHash") String tokenHash);

    /**
     * Acquires a row-level write lock so concurrent rotations of the same token
     * serialize: the loser observes the committed {@code revokedAt} and is
     * treated as reuse instead of issuing a second descendant.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select token from RefreshToken token where token.tokenHash = :tokenHash")
    Optional<RefreshToken> findByTokenHashForUpdate(@Param("tokenHash") String tokenHash);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update RefreshToken token
            set token.revokedAt = :now
            where token.familyId = :familyId and token.revokedAt is null
            """)
    int revokeFamily(@Param("familyId") UUID familyId, @Param("now") Instant now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update RefreshToken token
            set token.revokedAt = :now
            where token.userId = :userId and token.revokedAt is null
            """)
    int revokeAllForUser(@Param("userId") UUID userId, @Param("now") Instant now);

    /**
     * Transaction-scoped PostgreSQL advisory lock keyed by user id. The
     * surrounding SELECT keeps the query portable to Spring Data while the
     * function call is what actually takes the lock.
     */
    @Query(value = """
            SELECT 1 FROM (
                SELECT pg_advisory_xact_lock(hashtextextended(CAST(:userId AS text), 0))
            ) locked
            """, nativeQuery = true)
    int lockUser(@Param("userId") UUID userId);

    /**
     * Batched delete of tokens in dead families only (absolute family expiry
     * before the cutoff). The LIMIT keeps each statement short; callers loop.
     */
    @Modifying
    @Query(value = """
            DELETE FROM refresh_tokens
            WHERE id IN (
                SELECT id FROM refresh_tokens
                WHERE family_expires_at < :familyExpiredBefore
                ORDER BY family_expires_at
                LIMIT :limit
                FOR UPDATE SKIP LOCKED
            )
            """, nativeQuery = true)
    int deleteExpiredFamilies(
            @Param("familyExpiredBefore") Instant familyExpiredBefore, @Param("limit") int limit);
}
