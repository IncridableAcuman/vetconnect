package com.vetconnect.identity.infrastructure.persistence;

import com.vetconnect.identity.domain.AccountLoginThrottle;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SpringDataAccountLoginThrottleRepository extends JpaRepository<AccountLoginThrottle, String> {

    /**
     * Atomic insert-if-absent so parallel first-failures for one account
     * converge on a single row instead of racing a primary-key insert.
     */
    @Modifying
    @Query(value = """
            INSERT INTO login_throttles (account_key, failed_attempts, first_failure_at,
                                         consecutive_lockouts, updated_at)
            VALUES (:accountKey, 0, :now, 0, :now)
            ON CONFLICT (account_key) DO NOTHING
            """, nativeQuery = true)
    int insertIfAbsent(@Param("accountKey") String accountKey, @Param("now") Instant now);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select throttle from AccountLoginThrottle throttle where throttle.accountKey = :accountKey")
    Optional<AccountLoginThrottle> findByAccountKeyForUpdate(@Param("accountKey") String accountKey);
}
